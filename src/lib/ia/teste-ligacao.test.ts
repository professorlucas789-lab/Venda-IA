import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import type { ClienteRpc } from "@/lib/ia/financeiro";
import { executarTesteLigacao, reservaDoTeste, type DependenciasTeste, type RespostaIA } from "@/lib/ia/teste-ligacao";

// Fluxo do teste de ligação com clientes simulados: nenhum pedido à rede (nem à base nem à Anthropic).

const USER = "11111111-1111-4111-8111-111111111111";
const ID = "22222222-2222-4222-8222-222222222222";
const CHAVE = "33333333-3333-4333-8333-333333333333";
const pedido = { userId: USER, chaveIdempotencia: CHAVE };

type Resposta = { data?: unknown; error?: { message: string } | null } | Error;

function rpcSimulado(porFuncao: Record<string, Resposta[]>) {
  const chamadas: Array<{ funcao: string; argumentos: Record<string, unknown> }> = [];
  const cliente: ClienteRpc = {
    async rpc(funcao, argumentos) {
      chamadas.push({ funcao, argumentos });
      const r = porFuncao[funcao]?.shift();
      if (!r) throw new Error(`sem resposta simulada para ${funcao}`);
      if (r instanceof Error) throw r;
      return { data: r.data ?? null, error: r.error ?? null };
    }
  };
  return { cliente, chamadas, funcoes: () => chamadas.map((c) => c.funcao) };
}

function leitorSimulado(linha: Record<string, unknown> | null): SupabaseClient {
  const consulta = {
    select: () => consulta,
    eq: () => consulta,
    maybeSingle: async () => ({ data: linha, error: null })
  };
  return { from: () => consulta } as unknown as SupabaseClient;
}

const RESPOSTA_OK: RespostaIA = {
  model: "claude-opus-5-5",
  usage: { input_tokens: 30, output_tokens: 9 },
  content: [{ type: "text", text: "Ligação OK." }],
  stop_reason: "end_turn",
  _request_id: "req_abc"
};

const reservaAceite = { data: { id: ID, estado: "pendente", permitido: true, motivo: null, gasto_dia: 0, gasto_mes: 0, repetido: false } };
const inicioOk = { data: { ok: true, estado: "em_curso" } };
const conclusaoOk = { data: { ok: true, estado: "concluida", excedeu_reserva: false } };
const falhaOk = { data: { ok: true, estado: "falhou" } };

function deps(rpc: ClienteRpc | null, extra: Partial<DependenciasTeste> = {}) {
  let chamadasIA = 0;
  const registos: string[] = [];
  const d: DependenciasTeste = {
    chaveConfigurada: true,
    financeiro: rpc,
    leitor: leitorSimulado(null),
    chamarIA: async () => {
      chamadasIA += 1;
      return RESPOSTA_OK;
    },
    registar: (m) => registos.push(m),
    ...extra
  };
  if (extra.chamarIA) {
    const original = extra.chamarIA;
    d.chamarIA = async () => {
      chamadasIA += 1;
      return original();
    };
  }
  return { d, ia: () => chamadasIA, registos };
}

function erroApi(status: number, tipo: string, mensagem: string) {
  return Anthropic.APIError.generate(status, { type: "error", error: { type: tipo, message: mensagem } }, undefined, new Headers({ "request-id": "req_erro" }));
}

describe("executarTesteLigacao: caminho normal", () => {
  it("reservar → iniciar → IA → concluir, com o custo dos tokens reportados", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], concluir_execucao: [conclusaoOk] });
    const { d, ia } = deps(rpc.cliente);
    const r = await executarTesteLigacao(pedido, d);
    expect(r).toEqual({ ok: true, modelo: "claude-opus-5-5", custoUsd: 0.0003, tokensEntrada: 30, tokensSaida: 9, resposta: "Ligação OK." });
    expect(rpc.funcoes()).toEqual(["reservar_execucao", "iniciar_execucao", "concluir_execucao"]);
    expect(ia()).toBe(1);
    expect(rpc.chamadas[0].argumentos).toMatchObject({ p_user_id: USER, p_chave_idempotencia: CHAVE, p_tipo: "teste_ligacao", p_custo_reservado: reservaDoTeste() });
    expect(rpc.chamadas[2].argumentos).toMatchObject({ p_id: ID, p_user_id: USER, p_tokens_entrada: 30, p_tokens_saida: 9, p_custo_estimado: 0.0003, p_pedido_anthropic_id: "req_abc" });
  });
  it("a reserva do teste fica abaixo de 1 cêntimo... e abaixo do limite por execução", () => {
    expect(reservaDoTeste()).toBeGreaterThan(0);
    expect(reservaDoTeste()).toBeLessThanOrEqual(0.5);
  });
});

describe("executarTesteLigacao: nada é gasto quando não pode", () => {
  it("sem chave da IA: não reserva nem chama a IA", async () => {
    const rpc = rpcSimulado({});
    const { d, ia } = deps(rpc.cliente, { chaveConfigurada: false });
    const r = await executarTesteLigacao(pedido, d);
    expect(r).toMatchObject({ ok: false, erro: { codigo: "sem_chave" } });
    expect(rpc.chamadas).toEqual([]);
    expect(ia()).toBe(0);
  });
  it("sem chave secreta do Supabase: recusa antes de tudo", async () => {
    const { d, ia } = deps(null);
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "registo_indisponivel" } });
    expect(ia()).toBe(0);
  });
  it("bloqueada por limite: devolve a mensagem da base; não inicia nem chama a IA", async () => {
    const mensagem = "Chegou ao limite de $5,00 de hoje (já usou $4,99). Nada foi gasto. Pode continuar amanhã.";
    const rpc = rpcSimulado({ reservar_execucao: [{ data: { id: ID, estado: "bloqueada_por_limite", permitido: false, motivo: "dia", mensagem } }] });
    const { d, ia } = deps(rpc.cliente);
    const r = await executarTesteLigacao(pedido, d);
    expect(r).toMatchObject({ ok: false, erro: { codigo: "limite_do_vendaflow", mensagem } });
    expect(rpc.funcoes()).toEqual(["reservar_execucao"]);
    expect(ia()).toBe(0);
  });
  it("reserva expirada ao iniciar: não chama a IA", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [{ data: { ok: false, motivo: "reserva_expirada", estado: "falhou" } }] });
    const { d, ia } = deps(rpc.cliente);
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "reserva_expirada" } });
    expect(ia()).toBe(0);
  });
  it("erro da base ao reservar: lança (a rota responde 'nada foi gasto') e não chama a IA", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [{ error: { message: "timeout" } }] });
    const { d, ia } = deps(rpc.cliente);
    await expect(executarTesteLigacao(pedido, d)).rejects.toThrow(/reservar_execucao/);
    expect(ia()).toBe(0);
  });
});

describe("executarTesteLigacao: idempotência (mesma chave)", () => {
  it("pedido repetido de uma execução concluída devolve o resultado guardado, sem nova chamada", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [{ data: { id: ID, estado: "concluida", permitido: true, motivo: null, repetido: true } }] });
    const leitor = leitorSimulado({ id: ID, estado: "concluida", modelo: "claude-opus-5-5", tokens_entrada: 30, tokens_saida: 9, custo_estimado_usd: "0.000300", erro: null });
    const { d, ia } = deps(rpc.cliente, { leitor });
    const r = await executarTesteLigacao(pedido, d);
    expect(r).toMatchObject({ ok: true, repetido: true, custoUsd: 0.0003, tokensEntrada: 30, tokensSaida: 9 });
    expect(rpc.funcoes()).toEqual(["reservar_execucao"]);
    expect(ia()).toBe(0);
  });
  it.each([
    ["em_curso", "a_processar"],
    ["pendente", "a_processar"],
    ["por_reconciliar", "por_confirmar"],
    ["bloqueada_por_limite", "limite_do_vendaflow"]
  ])("pedido repetido em %s → %s, sem nova chamada", async (estado, codigo) => {
    const rpc = rpcSimulado({ reservar_execucao: [{ data: { id: ID, estado, permitido: estado !== "bloqueada_por_limite", motivo: null, repetido: true } }] });
    const leitor = leitorSimulado({ id: ID, estado, modelo: null, tokens_entrada: 0, tokens_saida: 0, custo_estimado_usd: 0, erro: null });
    const { d, ia } = deps(rpc.cliente, { leitor });
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo } });
    expect(ia()).toBe(0);
  });
  it("pedido repetido de uma execução falhada devolve o erro registado", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [{ data: { id: ID, estado: "falhou", permitido: true, motivo: null, repetido: true } }] });
    const leitor = leitorSimulado({ id: ID, estado: "falhou", modelo: null, tokens_entrada: 0, tokens_saida: 0, custo_estimado_usd: 0, erro: "chave_invalida: 401" });
    const { d } = deps(rpc.cliente, { leitor });
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "chave_invalida" } });
  });
});

describe("executarTesteLigacao: erros da IA → consumiu", () => {
  it("401 (chave inválida) → falhar com consumiu = nao", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], falhar_execucao: [falhaOk] });
    const { d } = deps(rpc.cliente, {
      chamarIA: async () => {
        throw erroApi(401, "authentication_error", "invalid x-api-key");
      }
    });
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "chave_invalida" } });
    const falha = rpc.chamadas.find((c) => c.funcao === "falhar_execucao");
    expect(falha?.argumentos).toMatchObject({ p_consumiu: "nao", p_pedido_anthropic_id: "req_erro" });
    expect(String(falha?.argumentos.p_erro)).toMatch(/^chave_invalida: /);
  });
  it("tempo esgotado → falhar com consumiu = desconhecido (fica por_reconciliar, custo = reserva)", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], falhar_execucao: [{ data: { ok: true, estado: "por_reconciliar" } }] });
    const { d } = deps(rpc.cliente, {
      chamarIA: async () => {
        throw new Anthropic.APIConnectionTimeoutError();
      }
    });
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "tempo_esgotado" } });
    expect(rpc.chamadas.find((c) => c.funcao === "falhar_execucao")?.argumentos).toMatchObject({ p_consumiu: "desconhecido" });
  });
  it("tokens inválidos na resposta → consumo desconhecido", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], falhar_execucao: [{ data: { ok: true, estado: "por_reconciliar" } }] });
    const { d } = deps(rpc.cliente, { chamarIA: async () => ({ ...RESPOSTA_OK, usage: { input_tokens: 1.5, output_tokens: 1 } }) });
    expect(await executarTesteLigacao(pedido, d)).toMatchObject({ ok: false, erro: { codigo: "desconhecido" } });
    expect(rpc.funcoes()).toEqual(["reservar_execucao", "iniciar_execucao", "falhar_execucao"]);
    expect(rpc.chamadas[2].argumentos).toMatchObject({ p_consumiu: "desconhecido" });
  });
});

describe("executarTesteLigacao: gravação final (concluir repetido uma vez)", () => {
  it("primeira gravação falha, segunda grava: sucesso sem aviso", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], concluir_execucao: [new TypeError("fetch failed"), conclusaoOk] });
    const { d, registos } = deps(rpc.cliente);
    const r = await executarTesteLigacao(pedido, d);
    expect(r.ok && r.aviso).toBeFalsy();
    expect(rpc.funcoes().filter((f) => f === "concluir_execucao")).toHaveLength(2);
    expect(registos.join(" ")).toMatch(/tentativa 1\/2/);
  });
  it("resposta da primeira perdeu-se e a repetição diz 'ja_concluida': sucesso", async () => {
    const rpc = rpcSimulado({
      reservar_execucao: [reservaAceite],
      iniciar_execucao: [inicioOk],
      concluir_execucao: [new TypeError("fetch failed"), { data: { ok: false, motivo: "ja_concluida", estado: "concluida" } }]
    });
    const { d } = deps(rpc.cliente);
    const r = await executarTesteLigacao(pedido, d);
    expect(r.ok).toBe(true);
    expect(r.ok && r.aviso).toBeFalsy();
  });
  it("as duas gravações falham: devolve o resultado com aviso; nunca 3 tentativas; não grava falha", async () => {
    const rpc = rpcSimulado({ reservar_execucao: [reservaAceite], iniciar_execucao: [inicioOk], concluir_execucao: [new Error("a"), { error: { message: "b" } }] });
    const { d } = deps(rpc.cliente);
    const r = await executarTesteLigacao(pedido, d);
    expect(r).toMatchObject({ ok: true, aviso: expect.stringMatching(/nunca zero/) });
    expect(rpc.funcoes()).toEqual(["reservar_execucao", "iniciar_execucao", "concluir_execucao", "concluir_execucao"]);
  });
});
