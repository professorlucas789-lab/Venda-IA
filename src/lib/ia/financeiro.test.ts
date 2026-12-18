import { describe, expect, it } from "vitest";
import {
  ErroFinanceiro,
  comUmaRepeticao,
  concluirExecucao,
  falharExecucao,
  iniciarExecucao,
  reservarExecucao,
  validarConsumo,
  type ClienteRpc
} from "@/lib/ia/financeiro";

const USER = "11111111-1111-4111-8111-111111111111";
const ID = "22222222-2222-4222-8222-222222222222";
const CHAVE = "33333333-3333-4333-8333-333333333333";

type Chamada = { funcao: string; argumentos: Record<string, unknown> };

function clienteSimulado(respostas: Array<{ data?: unknown; error?: { message: string; code?: string } | null } | Error>) {
  const chamadas: Chamada[] = [];
  const cliente: ClienteRpc = {
    async rpc(funcao, argumentos) {
      chamadas.push({ funcao, argumentos });
      const r = respostas.shift();
      if (!r) throw new Error("sem resposta simulada");
      if (r instanceof Error) throw r;
      return { data: r.data ?? null, error: r.error ?? null };
    }
  };
  return { cliente, chamadas };
}

const reservaBase = { userId: USER, agente: "sistema", tipo: "teste_ligacao", modelo: "claude-opus-5-5", custoReservadoUsd: 0.01564, chaveIdempotencia: CHAVE };

describe("reservarExecucao", () => {
  it("envia os nomes exatos dos parâmetros da função SQL e interpreta a resposta", async () => {
    const { cliente, chamadas } = clienteSimulado([
      { data: { id: ID, estado: "pendente", permitido: true, motivo: null, gasto_dia: "0.000000", gasto_mes: 1.5, repetido: false } }
    ]);
    const r = await reservarExecucao(cliente, reservaBase);
    expect(chamadas).toEqual([
      {
        funcao: "reservar_execucao",
        argumentos: {
          p_user_id: USER,
          p_agente: "sistema",
          p_tipo: "teste_ligacao",
          p_modelo: "claude-opus-5-5",
          p_custo_reservado: 0.01564,
          p_chave_idempotencia: CHAVE
        }
      }
    ]);
    expect(r).toEqual({ id: ID, estado: "pendente", permitido: true, motivo: null, mensagem: null, gastoDiaUsd: 0, gastoMesUsd: 1.5, repetido: false });
  });
  it("bloqueio por limite traz motivo e mensagem", async () => {
    const { cliente } = clienteSimulado([
      { data: { id: ID, estado: "bloqueada_por_limite", permitido: false, motivo: "dia", mensagem: "Chegou ao limite", gasto_dia: 5, gasto_mes: 5 } }
    ]);
    const r = await reservarExecucao(cliente, reservaBase);
    expect(r.permitido).toBe(false);
    expect(r.motivo).toBe("dia");
    expect(r.mensagem).toBe("Chegou ao limite");
  });
  it("pedido repetido (mesma chave) é assinalado", async () => {
    const { cliente } = clienteSimulado([{ data: { id: ID, estado: "concluida", permitido: true, motivo: null, repetido: true } }]);
    expect((await reservarExecucao(cliente, reservaBase)).repetido).toBe(true);
  });
  it("valida as entradas antes de chamar a base (nada é enviado)", async () => {
    const { cliente, chamadas } = clienteSimulado([]);
    await expect(reservarExecucao(cliente, { ...reservaBase, chaveIdempotencia: "x" })).rejects.toThrow(RangeError);
    await expect(reservarExecucao(cliente, { ...reservaBase, userId: "" })).rejects.toThrow(RangeError);
    await expect(reservarExecucao(cliente, { ...reservaBase, custoReservadoUsd: Number.NaN })).rejects.toThrow(RangeError);
    await expect(reservarExecucao(cliente, { ...reservaBase, custoReservadoUsd: -1 })).rejects.toThrow(RangeError);
    expect(chamadas).toEqual([]);
  });
  it("erro da base ou resposta inesperada → ErroFinanceiro", async () => {
    const { cliente } = clienteSimulado([
      { error: { message: "permission denied", code: "42501" } },
      { data: [1, 2] },
      { data: { id: "nao-uuid", estado: "pendente", permitido: true } },
      new TypeError("fetch failed")
    ]);
    await expect(reservarExecucao(cliente, reservaBase)).rejects.toMatchObject({ name: "ErroFinanceiro", codigo: "42501" });
    await expect(reservarExecucao(cliente, reservaBase)).rejects.toBeInstanceOf(ErroFinanceiro);
    await expect(reservarExecucao(cliente, reservaBase)).rejects.toBeInstanceOf(ErroFinanceiro);
    await expect(reservarExecucao(cliente, reservaBase)).rejects.toBeInstanceOf(ErroFinanceiro);
  });
});

describe("iniciar, concluir e falhar", () => {
  it("iniciar envia id e user_id", async () => {
    const { cliente, chamadas } = clienteSimulado([{ data: { ok: false, motivo: "reserva_expirada", estado: "falhou" } }]);
    expect(await iniciarExecucao(cliente, { id: ID, userId: USER })).toEqual({ ok: false, estado: "falhou", motivo: "reserva_expirada", excedeuReserva: false });
    expect(chamadas[0]).toEqual({ funcao: "iniciar_execucao", argumentos: { p_id: ID, p_user_id: USER } });
  });
  it("concluir envia tokens, custo e request-id", async () => {
    const { cliente, chamadas } = clienteSimulado([{ data: { ok: true, estado: "concluida", excedeu_reserva: false } }]);
    const r = await concluirExecucao(cliente, { id: ID, userId: USER, modelo: "claude-opus-5-5", tokensEntrada: 30, tokensSaida: 9, custoUsd: 0.0003, pedidoAnthropicId: "req_1" });
    expect(r.ok).toBe(true);
    expect(chamadas[0].argumentos).toEqual({
      p_id: ID,
      p_user_id: USER,
      p_modelo: "claude-opus-5-5",
      p_tokens_entrada: 30,
      p_tokens_saida: 9,
      p_custo_estimado: 0.0003,
      p_pedido_anthropic_id: "req_1"
    });
  });
  it("concluir recusa custo acima do teto dos tokens sem chamar a base", async () => {
    const { cliente, chamadas } = clienteSimulado([]);
    await expect(
      concluirExecucao(cliente, { id: ID, userId: USER, modelo: "m", tokensEntrada: 1000, tokensSaida: 1000, custoUsd: 0.060001, pedidoAnthropicId: null })
    ).rejects.toThrow(RangeError);
    expect(chamadas).toEqual([]);
  });
  it("falhar sem consumo não envia tokens; com consumo exige tokens e custo", async () => {
    const { cliente, chamadas } = clienteSimulado([{ data: { ok: true, estado: "falhou" } }, { data: { ok: true, estado: "falhou" } }]);
    await falharExecucao(cliente, { id: ID, userId: USER, erro: "chave_invalida: 401", consumiu: "nao" });
    expect(chamadas[0].argumentos).toEqual({ p_id: ID, p_user_id: USER, p_erro: "chave_invalida: 401", p_consumiu: "nao", p_pedido_anthropic_id: null });
    await falharExecucao(cliente, { id: ID, userId: USER, erro: "x", consumiu: "sim", tokensEntrada: 1, tokensSaida: 1, custoUsd: 0.00006 });
    expect(chamadas[1].argumentos).toMatchObject({ p_consumiu: "sim", p_tokens_entrada: 1, p_tokens_saida: 1, p_custo_estimado: 0.00006 });
    await expect(falharExecucao(cliente, { id: ID, userId: USER, erro: "x", consumiu: "sim" })).rejects.toThrow(RangeError);
    await expect(falharExecucao(cliente, { id: ID, userId: USER, erro: "x", consumiu: "talvez" as "nao" })).rejects.toThrow(RangeError);
  });
  it("validarConsumo: tokens inteiros ≥ 0, custo válido e ≤ teto", () => {
    expect(validarConsumo(30, 9, 0.0003)).toEqual({ entrada: 30, saida: 9, custo: 0.0003 });
    expect(() => validarConsumo(1.5, 1, 0)).toThrow(RangeError);
    expect(() => validarConsumo(-1, 1, 0)).toThrow(RangeError);
    expect(() => validarConsumo(1, 1, -0.000001)).toThrow(RangeError);
    expect(() => validarConsumo(1000, 1000, 0.06)).not.toThrow();
  });
});

describe("comUmaRepeticao (só uma repetição, 3.8)", () => {
  it("repete uma vez e devolve o resultado da segunda", async () => {
    let n = 0;
    const falhas: number[] = [];
    const r = await comUmaRepeticao(async () => {
      n += 1;
      if (n === 1) throw new Error("rede");
      return "ok";
    }, (_e, t) => falhas.push(t));
    expect(r).toBe("ok");
    expect(n).toBe(2);
    expect(falhas).toEqual([1]);
  });
  it("depois de 2 falhas devolve null (nunca 3 tentativas)", async () => {
    let n = 0;
    const r = await comUmaRepeticao(async () => {
      n += 1;
      throw new Error("rede");
    }, () => undefined);
    expect(r).toBeNull();
    expect(n).toBe(2);
  });
  it("erros de validação não são repetidos", async () => {
    let n = 0;
    await expect(
      comUmaRepeticao(async () => {
        n += 1;
        throw new RangeError("inválido");
      }, () => undefined)
    ).rejects.toThrow(RangeError);
    expect(n).toBe(1);
  });
});
