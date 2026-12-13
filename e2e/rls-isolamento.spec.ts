import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Isolamento RLS real entre dois utilizadores (etapa MVP-1A.2, H.7–H.10).
 *
 * Fala diretamente com a API do Supabase de TESTES, com sessões reais (Supabase Auth)
 * das contas A e B. Não usa a interface, o Preview nem a configuração da app.
 *
 * Proteções (todas avaliadas antes de qualquer pedido de rede):
 * - sem RLS_TESTE_REAL=1, o ficheiro é ignorado (skip) e não faz pedidos;
 * - com o modo ativo, falha se faltar alguma das condições abaixo;
 * - o destino tem de ser exatamente DESTINO_TESTES; a produção é recusada;
 * - só a chave PUBLICÁVEL é aceite (nunca sb_secret nem chaves JWT antigas);
 * - escrever exige RLS_ESCRITA_AUTORIZADA igual à referência do projeto de testes;
 * - cada pedido é verificado contra a origem autorizada e não segue redirecionamentos.
 *
 * Variáveis (definidas no terminal do dono, nunca em ficheiros):
 *   RLS_TESTE_REAL=1
 *   RLS_ESCRITA_AUTORIZADA=xgslodqvuzpithhmpnwg
 *   RLS_SUPABASE_URL=https://xgslodqvuzpithhmpnwg.supabase.co
 *   RLS_SUPABASE_PUBLISHABLE_KEY=sb_publishable_…
 *   RLS_EMAIL_A, RLS_PASSWORD_A, RLS_EMAIL_B, RLS_PASSWORD_B
 *   E2E_BASE_URL=<qualquer URL>  (impede que o Playwright arranque a app local com o .env.local)
 *
 * Nunca imprime palavras-passe, emails, JWTs, cookies, tokens de renovação nem chaves.
 */

const REF_TESTES = "xgslodqvuzpithhmpnwg";
const DESTINO_TESTES = `https://${REF_TESTES}.supabase.co`;
const REF_PRODUCAO_BLOQUEADA = "dfoxwpntwqrhnlppjzjp";
const MARCADOR = "[H7-RLS-TESTE]";
const TABELA = "produtos";

const MODO_ATIVO = process.env.RLS_TESTE_REAL === "1";

type Ambiente = {
  url: string;
  chave: string;
  emailA: string;
  passwordA: string;
  emailB: string;
  passwordB: string;
};

/** Valida tudo antes de criar clientes ou fazer pedidos. Lança um erro seguro (sem valores) se algo falhar. */
function validarAmbiente(): Ambiente {
  const env = process.env;
  const erros: string[] = [];

  if (env.RLS_TESTE_REAL !== "1") erros.push("RLS_TESTE_REAL tem de ser 1.");
  if (env.RLS_ESCRITA_AUTORIZADA !== REF_TESTES) {
    erros.push(`RLS_ESCRITA_AUTORIZADA tem de ser exatamente a referência do projeto de testes (${REF_TESTES}).`);
  }
  if (!env.E2E_BASE_URL) {
    erros.push("Defina E2E_BASE_URL para o Playwright não arrancar a app local (que usaria o .env.local).");
  }

  const url = env.RLS_SUPABASE_URL ?? "";
  if (url.includes(REF_PRODUCAO_BLOQUEADA)) erros.push("Destino de PRODUÇÃO recusado.");
  else if (url !== DESTINO_TESTES) erros.push(`RLS_SUPABASE_URL tem de ser exatamente ${DESTINO_TESTES}.`);

  const chave = env.RLS_SUPABASE_PUBLISHABLE_KEY ?? "";
  if (!chave.startsWith("sb_publishable_")) erros.push("Só é aceite uma chave publicável (sb_publishable_…).");
  if (/secret|service_role/i.test(chave) || chave.startsWith("eyJ")) erros.push("Chave privilegiada ou antiga recusada.");

  const emailA = (env.RLS_EMAIL_A ?? "").trim();
  const emailB = (env.RLS_EMAIL_B ?? "").trim();
  const passwordA = env.RLS_PASSWORD_A ?? "";
  const passwordB = env.RLS_PASSWORD_B ?? "";
  if (!emailA || !emailB) erros.push("Faltam RLS_EMAIL_A e/ou RLS_EMAIL_B.");
  if (!passwordA || !passwordB) erros.push("Faltam RLS_PASSWORD_A e/ou RLS_PASSWORD_B.");
  if (emailA && emailA.toLowerCase() === emailB.toLowerCase()) erros.push("As contas A e B têm de ser diferentes.");

  if (erros.length > 0) {
    throw new Error(`Teste RLS recusado antes de qualquer pedido:\n- ${erros.join("\n- ")}`);
  }
  return { url, chave, emailA, passwordA, emailB, passwordB };
}

/** fetch que só fala com o projeto de testes e não segue redirecionamentos. */
const fetchRestrito: typeof fetch = (input, init) => {
  const bruto = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const origem = new URL(bruto).origin;
  if (origem !== DESTINO_TESTES) {
    return Promise.reject(new Error("Pedido bloqueado: destino fora do projeto de testes."));
  }
  return fetch(input, { ...init, redirect: "error" });
};

/** Cliente isolado: sessão só em memória, sem renovação automática, sem partilha entre A, B e anónimo. */
function novoCliente(amb: Ambiente, nome: string): SupabaseClient {
  return createClient(amb.url, amb.chave, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: `rls-isolamento-${nome}`
    },
    global: { fetch: fetchRestrito }
  });
}

async function entrar(cliente: SupabaseClient, email: string, password: string, conta: string): Promise<string> {
  const { data, error } = await cliente.auth.signInWithPassword({ email, password });
  // Só o estado e o código: nunca o email, a palavra-passe ou o token.
  if (error || !data.user || !data.session) {
    throw new Error(`Login da conta ${conta} falhou (estado ${error?.status ?? "?"}, código ${error?.code ?? "?"}).`);
  }
  return data.user.id;
}

function produtoFicticio(id: string, letra: "A" | "B") {
  const precos = letra === "A" ? { preco_venda: 10000, custo_produto: 3000 } : { preco_venda: 20000, custo_produto: 6000 };
  return {
    id,
    nome: `${MARCADOR} Produto ${letra}`,
    tipo: "fisico",
    nicho: "teste-rls",
    ...precos,
    custo_entrega: 1000,
    taxa_entrega_efetiva: 70,
    promessa_principal: `Dado fictício de teste RLS (${letra})`,
    publico_alvo: "Nenhum (teste)",
    avaliacao: { procura: 3, dor: 3, criativo: 3, concorrencia: 3, riscoPoliticas: 3, riscoLogistico: 3 }
  };
}

const novoId = (sufixo: string) => `h7-rls-${sufixo}-${randomUUID()}`;

type Linha = { id: string; user_id: string; nome: string; estado: string; atualizado_em: string };
const COLUNAS = "id,user_id,nome,estado,atualizado_em";

/** Regista o resultado de cada pedido sem dados sensíveis. */
function registar(teste: string, r: { status: number; error: { code?: string } | null; data: unknown }) {
  const linhas = Array.isArray(r.data) ? r.data.length : r.data ? 1 : 0;
  console.log(`[RLS] ${teste}: HTTP ${r.status} · código ${r.error?.code ?? "-"} · linhas ${linhas}`);
}

async function lerPorId(cliente: SupabaseClient, id: string) {
  return cliente.from(TABELA).select(COLUNAS).eq("id", id).returns<Linha[]>();
}

/** Uma operação negada pode vir como erro de RLS (42501) ou como 0 linhas afetadas; nunca como linhas afetadas. */
function esperarNegado(teste: string, r: { status: number; error: { code?: string } | null; data: unknown }) {
  const linhas = Array.isArray(r.data) ? r.data.length : r.data ? 1 : 0;
  expect(linhas, `${teste}: nenhuma linha pode ser afetada ou devolvida`).toBe(0);
  if (r.error) {
    expect(r.error.code, `${teste}: erro inesperado (só é aceite a recusa do RLS)`).toBe("42501");
  } else {
    expect(r.status, `${teste}: sem erro, a resposta tem de ser 2xx com 0 linhas`).toBeGreaterThanOrEqual(200);
    expect(r.status).toBeLessThan(300);
  }
}

test.describe("Isolamento RLS real entre dois utilizadores (projeto de testes)", () => {
  test.describe.configure({ mode: "serial" });
  test.skip(!MODO_ATIVO, "Teste RLS real desativado. Só corre com RLS_TESTE_REAL=1 e as restantes condições.");

  let a: SupabaseClient | null = null;
  let b: SupabaseClient | null = null;
  let anonimo: SupabaseClient | null = null;
  let idUtilizadorA = "";
  let idUtilizadorB = "";
  const produtoA = novoId("a");
  const produtoB = novoId("b");
  const tentativaT7 = novoId("t7");
  const tentativaT8 = novoId("t8");
  /** IDs que este teste criou ou tentou criar, por dono esperado. A limpeza só toca nestes. */
  const idsDeA = [produtoA, tentativaT8];
  const idsDeB = [produtoB, tentativaT7];
  let originalB: Linha | null = null;
  /** Passa a true imediatamente antes da primeira escrita; sem escritas, a limpeza não tem nada a apagar. */
  let escritaIniciada = false;

  test.beforeAll(async () => {
    const amb = validarAmbiente(); // antes de qualquer cliente ou pedido

    a = novoCliente(amb, "a");
    b = novoCliente(amb, "b");
    anonimo = novoCliente(amb, "anonimo");
    idUtilizadorA = await entrar(a, amb.emailA, amb.passwordA, "A");
    idUtilizadorB = await entrar(b, amb.emailB, amb.passwordB, "B");
    expect(idUtilizadorA, "A e B têm de ser utilizadores diferentes").not.toBe(idUtilizadorB);

    // Sem resíduos de execuções anteriores (não apaga nada automaticamente).
    for (const [conta, cliente] of [["A", a], ["B", b]] as const) {
      const r = await cliente.from(TABELA).select("id").like("nome", `${MARCADOR}%`);
      expect(r.error, `conta ${conta}: leitura inicial falhou`).toBeNull();
      expect(r.data ?? [], `conta ${conta}: há produtos ${MARCADOR} de uma execução anterior`).toHaveLength(0);
    }

    // Cada dono cria o seu produto. user_id não é enviado: a base usa auth.uid().
    escritaIniciada = true;
    const criaA = await a.from(TABELA).insert(produtoFicticio(produtoA, "A")).select(COLUNAS).single<Linha>();
    registar("criar produto A (A)", criaA);
    expect(criaA.error).toBeNull();
    expect(criaA.data?.user_id).toBe(idUtilizadorA);

    const criaB = await b.from(TABELA).insert(produtoFicticio(produtoB, "B")).select(COLUNAS).single<Linha>();
    registar("criar produto B (B)", criaB);
    expect(criaB.error).toBeNull();
    expect(criaB.data?.user_id).toBe(idUtilizadorB);
    originalB = criaB.data;
  });

  test("T1: A lê o produto A", async () => {
    const r = await lerPorId(a!, produtoA);
    registar("T1", r);
    expect(r.error).toBeNull();
    expect(r.data).toHaveLength(1);
    expect(r.data![0].user_id).toBe(idUtilizadorA);
  });

  test("T2: A não lê o produto B", async () => {
    const r = await lerPorId(a!, produtoB);
    registar("T2", r);
    esperarNegado("T2", r);
    const controlo = await lerPorId(b!, produtoB);
    expect(controlo.data, "T2: o produto B tem de continuar a existir para B").toHaveLength(1);
  });

  test("T3: B lê o produto B", async () => {
    const r = await lerPorId(b!, produtoB);
    registar("T3", r);
    expect(r.error).toBeNull();
    expect(r.data).toHaveLength(1);
    expect(r.data![0].user_id).toBe(idUtilizadorB);
  });

  test("T4: B não lê o produto A", async () => {
    const r = await lerPorId(b!, produtoA);
    registar("T4", r);
    esperarNegado("T4", r);
    const controlo = await lerPorId(a!, produtoA);
    expect(controlo.data, "T4: o produto A tem de continuar a existir para A").toHaveLength(1);
  });

  test("T5: A não altera o produto B", async () => {
    const r = await a!
      .from(TABELA)
      .update({ nome: `${MARCADOR} ALTERADO POR A`, estado: "descartado" })
      .eq("id", produtoB)
      .select(COLUNAS);
    registar("T5", r);
    esperarNegado("T5", r);
    const depois = await lerPorId(b!, produtoB);
    expect(depois.data).toHaveLength(1);
    expect(depois.data![0], "T5: o produto B não pode ter mudado").toEqual(originalB);
  });

  test("T6: B não apaga o produto A", async () => {
    const r = await b!.from(TABELA).delete().eq("id", produtoA).select("id");
    registar("T6", r);
    esperarNegado("T6", r);
    const depois = await lerPorId(a!, produtoA);
    expect(depois.data, "T6: o produto A tem de continuar a existir").toHaveLength(1);
  });

  test("T7: A não cria um produto com o user_id de B", async () => {
    const r = await a!
      .from(TABELA)
      .insert({ ...produtoFicticio(tentativaT7, "B"), user_id: idUtilizadorB })
      .select("id");
    registar("T7", r);
    expect(r.error, "T7: a criação tem de ser recusada").not.toBeNull();
    esperarNegado("T7", r);
    expect((await lerPorId(b!, tentativaT7)).data, "T7: nenhuma linha nova para B").toHaveLength(0);
    expect((await lerPorId(a!, tentativaT7)).data, "T7: nenhuma linha nova para A").toHaveLength(0);
  });

  test("T8: B não cria um produto com o user_id de A", async () => {
    const r = await b!
      .from(TABELA)
      .insert({ ...produtoFicticio(tentativaT8, "A"), user_id: idUtilizadorA })
      .select("id");
    registar("T8", r);
    expect(r.error, "T8: a criação tem de ser recusada").not.toBeNull();
    esperarNegado("T8", r);
    expect((await lerPorId(a!, tentativaT8)).data, "T8: nenhuma linha nova para A").toHaveLength(0);
    expect((await lerPorId(b!, tentativaT8)).data, "T8: nenhuma linha nova para B").toHaveLength(0);
  });

  test("T9: sem sessão não se leem produtos", async () => {
    const r = await anonimo!.from(TABELA).select("id").like("nome", `${MARCADOR}%`);
    registar("T9", r);
    expect(r.data ?? [], "T9: nenhum dado pode ser devolvido").toHaveLength(0);
    expect(r.error, "T9: o acesso anónimo tem de ser recusado (anon sem privilégios)").not.toBeNull();
    expect(r.error!.code).toBe("42501");
  });

  test("T10: A não transfere o produto A para B", async () => {
    const r = await a!.from(TABELA).update({ user_id: idUtilizadorB }).eq("id", produtoA).select(COLUNAS);
    registar("T10", r);
    esperarNegado("T10", r);
    const deA = await lerPorId(a!, produtoA);
    expect(deA.data, "T10: o produto A continua visível para A").toHaveLength(1);
    expect(deA.data![0].user_id, "T10: o dono continua a ser A").toBe(idUtilizadorA);
    expect((await lerPorId(b!, produtoA)).data, "T10: B continua sem ver o produto A").toHaveLength(0);
  });

  test("T11: A altera legitimamente o produto A (controlo)", async () => {
    const r = await a!
      .from(TABELA)
      .update({ estado: "em_analise", atualizado_em: new Date().toISOString() })
      .eq("id", produtoA)
      .select(COLUNAS);
    registar("T11", r);
    expect(r.error).toBeNull();
    expect(r.data, "T11: exatamente 1 linha alterada").toHaveLength(1);
    expect((r.data as Linha[])[0].estado).toBe("em_analise");
    expect((r.data as Linha[])[0].user_id).toBe(idUtilizadorA);
  });

  test.afterAll(async () => {
    if (!MODO_ATIVO) return;
    const residuos: string[] = [];

    // Limpeza só dos IDs deste teste, com a sessão do dono e o marcador. Nunca um DELETE genérico.
    for (const [cliente, ids] of escritaIniciada
      ? ([
          [a, idsDeA],
          [b, idsDeB]
        ] as const)
      : []) {
      if (!cliente) {
        residuos.push(...ids.map((id) => `${id} (sessão indisponível; verificar)`));
        continue;
      }
      for (const id of ids) {
        const apagado = await cliente.from(TABELA).delete().eq("id", id).like("nome", `${MARCADOR}%`).select("id");
        if (apagado.error) console.log(`[RLS] limpeza ${id}: código ${apagado.error.code ?? "-"}`);
        const resta = await lerPorId(cliente, id);
        if (resta.error || (resta.data ?? []).length > 0) residuos.push(id);
      }
    }

    // Termina só as sessões deste teste (não as do navegador).
    for (const cliente of [a, b]) {
      if (cliente) await cliente.auth.signOut({ scope: "local" });
    }

    if (residuos.length > 0) {
      throw new Error(`FAIL na limpeza. Registos residuais (apenas IDs): ${residuos.join(", ")}`);
    }
    console.log("[RLS] limpeza: 0 resíduos; sessões de teste terminadas.");
  });
});
