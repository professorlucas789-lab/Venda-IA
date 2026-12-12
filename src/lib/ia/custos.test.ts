import { describe, expect, it } from "vitest";
import {
  PRECO_CONSERVADOR,
  arredondarUsd,
  calcularCustoUsd,
  custoDaResposta,
  custoMaximoPrevistoUsd,
  custoReservaUsd,
  formatarUsd,
  precoDoModelo
} from "@/lib/ia/custos";

describe("precoDoModelo", () => {
  it("Opus 5.5 custa $4 / $20 por milhão", () => {
    expect(precoDoModelo("claude-opus-5-5")).toEqual({ entrada: 4, saida: 20 });
  });
  it("modelo desconhecido usa o preço conservador (mais alto)", () => {
    expect(precoDoModelo("modelo-novo")).toEqual(PRECO_CONSERVADOR);
    expect(PRECO_CONSERVADOR.entrada).toBeGreaterThanOrEqual(5);
  });
});

describe("calcularCustoUsd", () => {
  it("1 milhão de tokens de entrada no Opus 5.5 = $4", () => {
    expect(calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 1_000_000, tokensSaida: 0 })).toBe(4);
  });
  it("1 milhão de tokens de saída no Opus 5.5 = $20", () => {
    expect(calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 0, tokensSaida: 1_000_000 })).toBe(20);
  });
  it("teste de ligação típico fica abaixo de 1 cêntimo", () => {
    const custo = calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 40, tokensSaida: 200 });
    expect(custo).toBeCloseTo(0.00416, 6);
    expect(custo).toBeLessThan(0.01);
  });
  it("zero tokens = zero", () => {
    expect(calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 0, tokensSaida: 0 })).toBe(0);
  });
  it("1 token de entrada = $0,000004 (sem perder precisão)", () => {
    expect(calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 1, tokensSaida: 0 })).toBe(0.000004);
  });
  it("tokens de cache contam ao preço de entrada (estimativa por excesso)", () => {
    expect(calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: 0, tokensSaida: 0, tokensCache: 1_000_000 })).toBe(4);
  });
  it("Haiku 5.5 é mais barato", () => {
    expect(calcularCustoUsd({ modelo: "claude-haiku-5-5", tokensEntrada: 1_000_000, tokensSaida: 1_000_000 })).toBe(0.6);
  });
  it.each([-1, 1.5, Number.NaN])("rejeita tokens inválidos (%s)", (valor) => {
    expect(() => calcularCustoUsd({ modelo: "claude-opus-5-5", tokensEntrada: valor, tokensSaida: 0 })).toThrow(RangeError);
  });
});

describe("custoMaximoPrevistoUsd e arredondamento", () => {
  it("conta todos os tokens de saída permitidos", () => {
    expect(custoMaximoPrevistoUsd("claude-opus-5-5", 100, 1000)).toBeCloseTo(0.0204, 6);
  });
  it("arredonda sempre para cima, a 6 casas", () => {
    expect(arredondarUsd(0.0000041)).toBe(0.000005);
    expect(arredondarUsd(0.1 + 0.2)).toBe(0.3);
  });
});

describe("formatarUsd", () => {
  it.each([
    [0, "$0,00"],
    [0.00416, "$0,0042"],
    [0.5, "$0,50"],
    [30, "$30,00"]
  ])("%s → %s", (valor, esperado) => {
    expect(formatarUsd(valor)).toBe(esperado);
  });
});

describe("custoReservaUsd e custoDaResposta", () => {
  it("a reserva usa o preço conservador (cobre um modelo de recurso mais caro)", () => {
    expect(custoReservaUsd(100, 300)).toBeCloseTo(0.016, 6);
    expect(custoReservaUsd(100, 300)).toBeLessThan(0.5);
  });
  it("sem iterações: usa o uso total e o modelo da resposta", () => {
    expect(custoDaResposta({ input_tokens: 40, output_tokens: 200 }, "claude-opus-5-5", "claude-opus-5-5")).toEqual({
      custoUsd: 0.00416,
      tokensEntrada: 40,
      tokensSaida: 200
    });
  });
  it("com recurso: soma cada tentativa ao preço do seu modelo", () => {
    const r = custoDaResposta(
      {
        input_tokens: 40,
        output_tokens: 100,
        iterations: [
          { type: "message", model: null, input_tokens: 40, output_tokens: 0 },
          { type: "fallback_message", model: "claude-opus-5", input_tokens: 40, output_tokens: 100 }
        ]
      },
      "claude-opus-5-5",
      "claude-opus-5"
    );
    // 40×4 + 40×5 + 100×25 = 2860 micro-dólares
    expect(r).toEqual({ custoUsd: 0.00286, tokensEntrada: 80, tokensSaida: 100 });
  });
  it("valores nulos contam como zero", () => {
    expect(custoDaResposta({ input_tokens: null, output_tokens: null }, "claude-opus-5-5", "claude-opus-5-5").custoUsd).toBe(0);
  });
});
