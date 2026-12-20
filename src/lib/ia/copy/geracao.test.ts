import Anthropic from "@anthropic-ai/sdk";
import { beforeEach, describe, expect, it } from "vitest";
import { BaseSimulada } from "@/lib/ia/copy/base-simulada";
import { chaveDerivada } from "@/lib/ia/copy/chaves";
import { executarDecisao } from "@/lib/ia/copy/decisao";
import { gerarCopy, MOTIVO_INTERROMPIDO, previsaoGeracao, type DadosGeracao, type DependenciasGeracao, type RespostaIA } from "@/lib/ia/copy/geracao";
import type { PedidoIA } from "@/lib/ia/copy/pedidos";
import { respostaSimulada } from "@/lib/ia/copy/simulado";
import { MENSAGEM_PREJUIZO } from "@/lib/ia/copy/verificacao";
import type { Oferta, Produto } from "@/types";

// Orquestração da geração com a base simulada e a IA simulada: nenhum pedido à rede.

const USER = "11111111-1111-4111-8111-111111111111";
const CHAVE = "33333333-3333-4333-8333-333333333333";
const CHAVE2 = "44444444-4444-4444-8444-444444444444";

const produto: Produto = {
  id: "produto-1",
  nome: "Escova alisadora",
  tipo: "fisico",
  nicho: "beleza",
  precoVenda: 15000,
  custoProduto: 4000,
  custoEntrega: 2000,
  taxaEntregaEfetiva: 70,
  promessaPrincipal: "Cabelo liso em casa",
  publicoAlvo: "Mulheres de 20 a 45 anos",
  provas: "Garantia de 7 dias",
  estado: "em_teste",
  avaliacao: { procura: 4, dor: 4, criativo: 4, concorrencia: 3, riscoPoliticas: 4, riscoLogistico: 4 },
  criadoEm: "2026-12-01T00:00:00.000Z",
  atualizadoEm: "2026-12-01T00:00:00.000Z"
};

const oferta: Oferta = {
  id: "oferta-1",
  produtoId: "produto-1",
  nome: "Kit 2",
  angulo: "dor",
  headline: "Chega de salão",
  promessa: "Cabelo liso em casa",
  precoOferta: 25000,
  quantidade: 2,
  pagamentoNaEntrega: true,
  objecoes: [],
  whatsapp: "244923000000",
  criadoEm: "2026-12-01T00:00:00.000Z",
  atualizadoEm: "2026-12-01T00:00:00.000Z"
};

const COPY_OK = {
  headlines: ["Cabelo liso em casa", "Leve 2 por 25 000 Kz", "Pague só na entrega"],
  anuncioCurto: "Kit com 2 escovas por 25 000 Kz.",
  anuncioLongo: "Cabelo liso sem sair de casa. Cada escova sai a 12 500 Kz.",
  mensagemWhatsapp: "Olá, quero o kit de 2.",
  objecoes: [
    { objecao: "É caro?", resposta: "Sai a 12 500 Kz por escova." },
    { objecao: "Demora?", resposta: "Entregamos em 48 horas." },
    { objecao: "Funciona?", resposta: "Tem garantia de 7 dias." }
  ]
};

function resposta(corpo: unknown, extra: Partial<RespostaIA> = {}): RespostaIA {
  return {
    model: "claude-opus-5-5",
    usage: { input_tokens: 1500, output_tokens: 2000 },
    content: [{ type: "text", text: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }],
    stop_reason: "end_turn",
    _request_id: "req_1",
    ...extra
  };
}

const REVISOR_OK = resposta({ resultado: "aprovado", motivos: [] }, { usage: { input_tokens: 3000, output_tokens: 300 } });

let base: BaseSimulada;
let pedidosIA: PedidoIA[];
let respostasIA: Array<RespostaIA | Error | ((p: PedidoIA) => RespostaIA | Promise<RespostaIA>)>;
let dados: DadosGeracao;

function deps(extra: Partial<DependenciasGeracao> = {}): DependenciasGeracao {
  return {
    financeiro: base.cliente(),
    modo: "real",
    chaveConfigurada: true,
    carregar: async (id) => (id === "oferta-1" ? dados : null),
    versaoPorId: base.versaoPorId,
    versaoViva: base.versaoViva,
    versaoEmCurso: base.versaoEmCurso,
    chamarIA: async (p) => {
      pedidosIA.push(p);
      const r = respostasIA.shift();
      if (!r) throw new Error("sem resposta simulada da IA");
      if (r instanceof Error) throw r;
      return typeof r === "function" ? r(p) : r;
    },
    agora: base.agora,
    registar: () => {},
    ...extra
  };
}

const pedido = { userId: USER, ofertaId: "oferta-1", chave: CHAVE, motivo: "inicial" as const, grupoId: null };

beforeEach(() => {
  base = new BaseSimulada();
  pedidosIA = [];
  respostasIA = [];
  dados = { produto, oferta, marca: null, preferencias: [] };
});

describe("geração completa", () => {
  it("Copywriter + Revisor aprovados → aguarda_aprovacao, 2 execuções concluídas e ligadas", async () => {
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const r = await gerarCopy(pedido, deps());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.entregavel.estado).toBe("aguarda_aprovacao");
    expect(r.parecer?.resultado).toBe("aprovado");
    expect(base.chamadas).toEqual([
      "criar_versao_entregavel",
      "reservar_execucao",
      "reservar_execucao",
      "ligar_execucao_entregavel",
      "ligar_execucao_entregavel",
      "iniciar_execucao",
      "concluir_execucao",
      "gravar_conteudo_entregavel",
      "iniciar_execucao",
      "concluir_execucao",
      "gravar_parecer_entregavel"
    ]);
    expect(base.execucoes.map((e) => [e.agente, e.estado, e.entregavelId])).toEqual([
      ["copywriter", "concluida", r.entregavel.id],
      ["revisor", "concluida", r.entregavel.id]
    ]);
    // 1500×4 + 2000×20 = $0,046; 3000×4 + 300×20 = $0,018
    expect(r.custoUsd).toBe(0.064);
    expect(base.execucoes.map((e) => e.reservado)).toEqual([0.26396, 0.14611].map((x) => expect.closeTo(x, 2)) as unknown as number[]);
    expect(pedidosIA.map((p) => [p.max_tokens, p.output_config?.effort, p.fallbacks])).toEqual([
      [5000, "medium", "default"],
      [2000, "low", "default"]
    ]);
  });

  it("chaves das execuções derivadas da chave do clique", async () => {
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    await gerarCopy(pedido, deps());
    expect(base.execucoes.map((e) => e.chave)).toEqual([chaveDerivada(CHAVE, "copywriter"), chaveDerivada(CHAVE, "revisor")]);
  });

  it("IA simulada: aguarda_aprovacao com custo $0", async () => {
    const r = await gerarCopy(pedido, deps({ modo: "simulado", chaveConfigurada: false, chamarIA: async (p) => respostaSimulada(p) }));
    expect(r.ok && r.entregavel.estado).toBe("aguarda_aprovacao");
    expect(r.ok && r.custoUsd).toBe(0);
    expect(base.execucoes.every((e) => e.estado === "concluida" && e.modelo === "simulado")).toBe(true);
  });
});

describe("1B3.2 — T3: verificação financeira antes da IA", () => {
  it("margem ≤ 0 → 422, 0 chamadas à base, 0 à IA, $0", async () => {
    dados = { ...dados, oferta: { ...oferta, precoOferta: 9000 } };
    const r = await gerarCopy(pedido, deps());
    expect(r).toMatchObject({ ok: false, status: 422, erro: { codigo: "prejuizo", mensagem: MENSAGEM_PREJUIZO } });
    expect(base.chamadas).toEqual([]);
    expect(base.execucoes).toEqual([]);
    expect(base.versoes).toEqual([]);
    expect(pedidosIA).toEqual([]);
  });

  it("aviso (CPA máximo < 1000 Kz) não bloqueia", async () => {
    dados = { ...dados, oferta: { ...oferta, precoOferta: 11000 } };
    respostasIA = [
      resposta({ ...COPY_OK, headlines: ["a", "b", "c"], anuncioCurto: "x", anuncioLongo: "y", objecoes: COPY_OK.objecoes.map((o) => ({ ...o, resposta: "ok" })) }),
      REVISOR_OK
    ];
    const r = await gerarCopy(pedido, deps());
    expect(r.ok).toBe(true);
    expect(r.ok && r.avisos.length).toBeGreaterThan(0);
  });

  it("dados demasiado longos → 422 antes de escrever (reserva > $0,50)", async () => {
    dados = { ...dados, produto: { ...produto, provas: "x".repeat(40_000) } };
    const r = await gerarCopy(pedido, deps());
    expect(r).toMatchObject({ ok: false, status: 422, erro: { codigo: "reserva_excedida" } });
    expect(base.chamadas).toEqual([]);
  });

  it("oferta de outro utilizador → 404 sem escrever", async () => {
    const r = await gerarCopy({ ...pedido, ofertaId: "oferta-2" }, deps());
    expect(r).toMatchObject({ ok: false, status: 404 });
    expect(base.chamadas).toEqual([]);
  });

  it("sem chave da IA (modo real) → 503 sem escrever", async () => {
    const r = await gerarCopy(pedido, deps({ chaveConfigurada: false }));
    expect(r).toMatchObject({ ok: false, status: 503, erro: { codigo: "sem_chave" } });
    expect(base.chamadas).toEqual([]);
  });

  it("contexto diferente → 422", async () => {
    const r = await gerarCopy({ ...pedido, contexto: { mercado: "PT", idioma: "pt-PT", moeda: "EUR" } }, deps());
    expect(r).toMatchObject({ ok: false, status: 422, erro: { mensagem: "Por agora só Angola (pt-AO, Kz)." } });
  });
});

describe("1B3.3 — T9: idempotência, uma geração por oferta, limites", () => {
  it("mesma chave → 1 geração, sem nova chamada à IA nem novas reservas", async () => {
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const r1 = await gerarCopy(pedido, deps());
    const r2 = await gerarCopy(pedido, deps());
    expect(r2).toMatchObject({ ok: true, repetida: true });
    expect(r1.ok && r2.ok && r2.entregavel.id === r1.entregavel.id).toBe(true);
    expect(pedidosIA).toHaveLength(2);
    expect(base.execucoes).toHaveLength(2);
    expect(base.versoes).toHaveLength(1);
  });

  it("2.ª chave na mesma oferta durante a geração → 409", async () => {
    respostasIA = [
      async () => {
        const r = await gerarCopy({ ...pedido, chave: CHAVE2 }, deps());
        expect(r).toMatchObject({ ok: false, status: 409, erro: { codigo: "geracao_em_curso" } });
        return resposta(COPY_OK);
      },
      REVISOR_OK
    ];
    const r = await gerarCopy(pedido, deps());
    expect(r.ok).toBe(true);
    expect(base.versoes).toHaveLength(1);
    expect(base.execucoes).toHaveLength(2);
  });

  it("versão presa há mais de 10 minutos é marcada falhou e a nova geração continua", async () => {
    base.versoes.push({
      id: "99999999-9999-4999-8999-999999999999",
      grupoId: "99999999-9999-4999-8999-999999999999",
      ofertaId: "oferta-1",
      versao: 1,
      motivo: "inicial",
      estado: "rascunho",
      conteudo: {},
      parecer: null,
      comentario: null,
      motivoFalha: null,
      chave: "55555555-5555-4555-8555-555555555555",
      atualizadoEm: "2026-12-21T09:49:00.000Z",
      validadoTecnica: false
    });
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const r = await gerarCopy(pedido, deps());
    expect(r.ok).toBe(true);
    expect(base.versoes[0]).toMatchObject({ estado: "falhou", motivoFalha: expect.stringContaining("10 minutos") });
  });

  it("versão em curso há menos de 10 minutos → 409, não é tocada", async () => {
    base.versoes.push({
      id: "99999999-9999-4999-8999-999999999999",
      grupoId: "99999999-9999-4999-8999-999999999999",
      ofertaId: "oferta-1",
      versao: 1,
      motivo: "inicial",
      estado: "em_revisao",
      conteudo: {},
      parecer: null,
      comentario: null,
      motivoFalha: null,
      chave: "55555555-5555-4555-8555-555555555555",
      atualizadoEm: "2026-12-21T09:55:00.000Z",
      validadoTecnica: false
    });
    const r = await gerarCopy(pedido, deps());
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect(base.versoes[0].estado).toBe("em_revisao");
  });

  it("limite diário no Copywriter → 429, 0 chamadas à IA, versão falhou", async () => {
    base.gastoDia = 4.8;
    const r = await gerarCopy(pedido, deps());
    expect(r).toMatchObject({ ok: false, status: 429, erro: { codigo: "limite_do_vendaflow", mensagem: "Limite diário de $5 atingido." } });
    expect(pedidosIA).toEqual([]);
    expect(base.execucoes.map((e) => e.estado)).toEqual(["bloqueada_por_limite"]);
    expect(base.versoes[0].estado).toBe("falhou");
  });

  it("limite diário só no Revisor → a reserva do Copywriter é libertada, 0 chamadas, gasto $0", async () => {
    base.gastoDia = 4.6;
    const r = await gerarCopy(pedido, deps());
    expect(r).toMatchObject({ ok: false, status: 429 });
    expect(pedidosIA).toEqual([]);
    expect(base.execucoes.map((e) => [e.agente, e.estado, e.custo])).toEqual([
      ["copywriter", "falhou", 0],
      ["revisor", "bloqueada_por_limite", 0]
    ]);
    expect(base.versoes[0].estado).toBe("falhou");
  });
});

describe("1B3.4 — T2 integrado: resposta inválida", () => {
  it.each([
    ["faltam objeções", resposta({ ...COPY_OK, objecoes: COPY_OK.objecoes.slice(0, 2) }), "objeções"],
    ["JSON inválido", resposta("{\"headlines\": ["), "JSON inválido"],
    ["cortada (max_tokens)", resposta(COPY_OK, { stop_reason: "max_tokens" }), "cortada"],
    ["recusa (refusal)", resposta("", { stop_reason: "refusal" }), "recusou"]
  ])("%s → versão falhou com motivo; execução falhou com o custo efetivo; Revisor libertado", async (_n, r, motivo) => {
    respostasIA = [r];
    const g = await gerarCopy(pedido, deps());
    expect(g).toMatchObject({ ok: false, status: 502, erro: { codigo: "resposta_invalida" } });
    expect(base.versoes[0].estado).toBe("falhou");
    expect(base.versoes[0].motivoFalha).toContain(motivo);
    const [copy, rev] = base.execucoes;
    expect(copy).toMatchObject({ estado: "falhou", custo: 0.046 });
    expect(copy.erro).toContain("resposta_invalida");
    expect(rev).toMatchObject({ estado: "falhou", custo: 0 });
    expect(pedidosIA).toHaveLength(1);
  });

  it("erro da API (529) → execução fechada, versão falhou, Revisor libertado", async () => {
    respostasIA = [Anthropic.APIError.generate(529, { type: "error", error: { type: "overloaded_error", message: "Overloaded" } }, undefined, new Headers())];
    const g = await gerarCopy(pedido, deps());
    expect(g).toMatchObject({ ok: false, status: 503, erro: { codigo: "sobrecarregado" } });
    expect(base.versoes[0].estado).toBe("falhou");
    expect(base.execucoes.every((e) => e.estado === "falhou" || e.estado === "por_reconciliar")).toBe(true);
    expect(base.execucoes[1]).toMatchObject({ estado: "falhou", custo: 0 });
  });

  it("Revisor (IA) com resposta inválida → versão falhou; Copywriter concluído e pago", async () => {
    respostasIA = [resposta(COPY_OK), resposta({ resultado: "reprovado", motivos: [] })];
    const g = await gerarCopy(pedido, deps());
    expect(g).toMatchObject({ ok: false, status: 502 });
    expect(base.versoes[0].estado).toBe("falhou");
    expect(base.execucoes.map((e) => e.estado)).toEqual(["concluida", "falhou"]);
    expect(base.execucoes[1].custo).toBeGreaterThan(0);
  });

  it("erro de comunicação ao ligar → 500, versão falhou, reservas fechadas sem custo", async () => {
    base.falharEm.set("ligar_execucao_entregavel", new Error("rede"));
    const g = await gerarCopy(pedido, deps());
    expect(g).toMatchObject({ ok: false, status: 500 });
    expect(base.versoes[0].estado).toBe("falhou");
    expect(base.execucoes.map((e) => [e.estado, e.custo])).toEqual([
      ["falhou", 0],
      ["falhou", 0]
    ]);
    expect(pedidosIA).toEqual([]);
  });
});

describe("Revisor", () => {
  it("regras reprovam (termo de risco) → corrigir, sem chamar a IA do Revisor (custo 0)", async () => {
    respostasIA = [resposta({ ...COPY_OK, anuncioCurto: "Resultados garantidos em 7 dias." })];
    const g = await gerarCopy(pedido, deps());
    expect(g.ok && g.entregavel.estado).toBe("corrigir");
    expect(g.ok && g.parecer?.ia).toBeNull();
    expect(pedidosIA).toHaveLength(1);
    expect(base.execucoes[1]).toMatchObject({ agente: "revisor", estado: "falhou", custo: 0 });
  });

  it("preço divergente → corrigir", async () => {
    respostasIA = [resposta({ ...COPY_OK, anuncioCurto: "Antes 40 000 Kz, agora 25 000 Kz." })];
    const g = await gerarCopy(pedido, deps());
    expect(g.ok && g.parecer?.regras.precosDivergentes).toHaveLength(1);
  });

  it("palavra proibida da marca → corrigir", async () => {
    dados = { ...dados, marca: { id: "m1", nome: "Lisa", tomDeVoz: null, publico: null, palavrasProibidas: ["salão"] } };
    respostasIA = [resposta({ ...COPY_OK, headlines: ["Esqueça o salão", "b", "c"] })];
    const g = await gerarCopy(pedido, deps());
    expect(g.ok && g.entregavel.estado).toBe("corrigir");
  });

  it("IA do Revisor reprova → corrigir, com as duas execuções pagas", async () => {
    respostasIA = [resposta(COPY_OK), resposta({ resultado: "reprovado", motivos: [{ campo: "anuncioLongo", trecho: "x", motivo: "promessa sem prova", sugestao: "" }] })];
    const g = await gerarCopy(pedido, deps());
    expect(g.ok && g.entregavel.estado).toBe("corrigir");
    expect(base.execucoes.map((e) => e.estado)).toEqual(["concluida", "concluida"]);
  });
});

describe("Interromper", () => {
  it("versão interrompida durante o Copywriter → 409; custo do Copywriter registado; Revisor libertado", async () => {
    respostasIA = [
      async () => {
        const v = base.versoes[0];
        await base.cliente().rpc("marcar_falha_entregavel", { p_user_id: USER, p_id: v.id, p_motivo: MOTIVO_INTERROMPIDO });
        return resposta(COPY_OK);
      }
    ];
    const g = await gerarCopy(pedido, deps());
    expect(g).toMatchObject({ ok: false, status: 409, erro: { codigo: "interrompido" } });
    expect(base.versoes[0]).toMatchObject({ estado: "falhou", motivoFalha: MOTIVO_INTERROMPIDO });
    expect(base.execucoes.map((e) => [e.estado, e.custo])).toEqual([
      ["concluida", 0.046],
      ["falhou", 0]
    ]);
  });
});

describe("correção e nova tentativa", () => {
  it("correção a partir de corrigir leva o comentário e os motivos do Revisor", async () => {
    respostasIA = [resposta({ ...COPY_OK, anuncioCurto: "Resultados garantidos." })];
    const g1 = await gerarCopy(pedido, deps());
    if (!g1.ok) throw new Error("devia ter gerado");
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const g2 = await gerarCopy({ ...pedido, chave: CHAVE2, motivo: "correcao", grupoId: g1.entregavel.grupoId, comentario: "Tom mais leve" }, deps());
    expect(g2.ok && g2.entregavel).toMatchObject({ versao: 2, estado: "aguarda_aprovacao" });
    const mensagem = String(pedidosIA[1].messages[0].content);
    expect(mensagem).toContain("Tom mais leve");
    expect(mensagem).toContain("Resultados garantidos");
  });

  it("nova tentativa a partir de falhou", async () => {
    respostasIA = [resposta("x")];
    const g1 = await gerarCopy(pedido, deps());
    expect(g1.ok).toBe(false);
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const g2 = await gerarCopy({ ...pedido, chave: CHAVE2, motivo: "nova_tentativa", grupoId: base.versoes[0].grupoId }, deps());
    expect(g2.ok && g2.entregavel.versao).toBe(2);
  });
});

describe("1B3.5 — T11: decisões e \"lembrar\"", () => {
  async function versaoAguarda() {
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const g = await gerarCopy(pedido, deps());
    if (!g.ok) throw new Error("devia ter gerado");
    return g.entregavel.id;
  }
  const depsDecisao = () => ({ sessao: base.cliente(), versaoPorId: base.versaoPorId, gerar: (p: Parameters<typeof gerarCopy>[0]) => gerarCopy(p, deps()) });

  it("corrigir sem lembrar → 0 preferências; nova versão gerada no mesmo pedido", async () => {
    const id = await versaoAguarda();
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const r = await executarDecisao({ userId: USER, entregavelId: id, decisao: { decisao: "corrigir", comentario: "Mais curto", lembrar: false, chave: CHAVE2 } }, depsDecisao());
    expect(r.ok && r.estadoNovo).toBe("corrigir");
    expect(r.ok && r.correcao).toMatchObject({ ok: true, entregavel: { versao: 2, estado: "aguarda_aprovacao" } });
    expect(base.preferencias).toEqual([]);
  });

  it("corrigir com lembrar → 1 preferência com origem correcao", async () => {
    const id = await versaoAguarda();
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    await executarDecisao({ userId: USER, entregavelId: id, decisao: { decisao: "corrigir", comentario: "Sem emojis", lembrar: true, chave: CHAVE2 } }, depsDecisao());
    expect(base.preferencias).toEqual([{ id: expect.any(String), texto: "Sem emojis", origem: "correcao" }]);
  });

  it("corrigir repetido (mesma chave) → sem versão nem chamadas novas", async () => {
    const id = await versaoAguarda();
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const d = { userId: USER, entregavelId: id, decisao: { decisao: "corrigir" as const, comentario: "Mais curto", lembrar: false, chave: CHAVE2 } };
    await executarDecisao(d, depsDecisao());
    const r2 = await executarDecisao(d, depsDecisao());
    expect(r2.ok && r2.repetida).toBe(true);
    expect(r2.ok && r2.correcao).toMatchObject({ ok: true, repetida: true });
    expect(base.versoes).toHaveLength(2);
    expect(pedidosIA).toHaveLength(4);
  });

  it("aprovar → aprovado; rejeitar uma versão final → 409", async () => {
    const id = await versaoAguarda();
    const r = await executarDecisao({ userId: USER, entregavelId: id, decisao: { decisao: "aprovar", comentario: null, lembrar: false, chave: CHAVE2 } }, depsDecisao());
    expect(r).toMatchObject({ ok: true, estadoNovo: "aprovado", correcao: null });
    const r2 = await executarDecisao(
      { userId: USER, entregavelId: id, decisao: { decisao: "rejeitar", comentario: "não", lembrar: false, chave: "66666666-6666-4666-8666-666666666666" } },
      depsDecisao()
    );
    expect(r2).toMatchObject({ ok: false, status: 409 });
  });

  it("aprovar uma versão reprovada pelo Revisor é recusado (a base recusa)", async () => {
    respostasIA = [resposta({ ...COPY_OK, anuncioCurto: "Resultados garantidos." })];
    const g = await gerarCopy(pedido, deps());
    if (!g.ok) throw new Error("devia ter gerado");
    const r = await executarDecisao({ userId: USER, entregavelId: g.entregavel.id, decisao: { decisao: "aprovar", comentario: null, lembrar: false, chave: CHAVE2 } }, depsDecisao());
    expect(r).toMatchObject({ ok: false, status: 409 });
  });
});

describe("1B4.1 — pré-visualização do botão", () => {
  it("o máximo autorizado é igual à soma das reservas que a geração faz", async () => {
    const prev = previsaoGeracao(dados);
    respostasIA = [resposta(COPY_OK), REVISOR_OK];
    const g = await gerarCopy(pedido, deps());
    expect(g.ok).toBe(true);
    const reservado = base.execucoes.reduce((s, e) => s + e.reservado, 0);
    expect(prev.maximoUsd).toBeCloseTo(reservado, 10);
    expect(prev).toMatchObject({ bloqueio: null, cabe: true, motivo: null });
    expect(prev.estimadoUsd).toBeGreaterThan(0);
    expect(prev.estimadoUsd).toBeLessThan(prev.maximoUsd);
  });

  it("margem ≤ 0 → bloqueio na pré-visualização (sem pedidos)", () => {
    const prev = previsaoGeracao({ ...dados, oferta: { ...oferta, precoOferta: 1000 } });
    expect(prev.bloqueio).toBe(MENSAGEM_PREJUIZO);
    expect(pedidosIA).toHaveLength(0);
  });
});
