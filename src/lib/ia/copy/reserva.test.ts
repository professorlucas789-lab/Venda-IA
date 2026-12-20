import { describe, expect, it } from "vitest";
import { CONTEXTO_PADRAO } from "@/lib/ia/copy/contexto";
import { validarConteudoCopy } from "@/lib/ia/copy/validacao";
import { instrucoesCopywriter } from "@/lib/ia/copy/instrucoes";
import { entradaCopywriter } from "@/lib/ia/copy/dados-teste";
import {
  conteudoMaximo,
  COPYWRITER_MAX_TOKENS,
  estimarTokens,
  MOTIVO_RESERVA_EXCEDIDA,
  planearReserva,
  REVISOR_MAX_TOKENS,
  tokensDoPedido,
  tokensRevisorPiorCaso
} from "@/lib/ia/copy/reserva";

// Preço conservador: $10 / $50 por milhão. Saída fixa: 5000 × 50 + 2000 × 50 = $0,35.
// Sobram $0,15 para a entrada dos dois pedidos: 15 000 tokens × $10/M.

describe("1B2.4 — reserva da geração (preço conservador)", () => {
  it("max_tokens propostos: 5000 e 2000", () => {
    expect(COPYWRITER_MAX_TOKENS).toBe(5000);
    expect(REVISOR_MAX_TOKENS).toBe(2000);
  });

  it("fronteira: total exatamente $0,50 cabe", () => {
    const p = planearReserva(10_000, 5_000);
    expect(p.copywriterUsd).toBe(0.35);
    expect(p.revisorUsd).toBe(0.15);
    expect(p.totalUsd).toBe(0.5);
    expect(p.cabe).toBe(true);
    expect(p.motivo).toBeNull();
  });

  it("fronteira: 1 token a mais ($0,50001) não cabe", () => {
    const p = planearReserva(10_001, 5_000);
    expect(p.totalUsd).toBe(0.50001);
    expect(p.cabe).toBe(false);
    expect(p.motivo).toBe(MOTIVO_RESERVA_EXCEDIDA);
  });

  it("sem entrada: só a saída, $0,35", () => {
    expect(planearReserva(0, 0).totalUsd).toBe(0.35);
  });

  it("um pedido sozinho acima de $0,50 nunca cabe", () => {
    expect(planearReserva(30_000, 0).cabe).toBe(false);
  });

  it("caso real: oferta típica + Revisor no pior caso cabe em ≤ $0,50 (alvo do contrato ≈ $0,42)", () => {
    const e = entradaCopywriter();
    const tc = tokensDoPedido(instrucoesCopywriter(e));
    const tr = tokensRevisorPiorCaso({ produto: e.produto, oferta: e.oferta, marca: e.marca, contexto: CONTEXTO_PADRAO });
    const p = planearReserva(tc, tr);
    expect(p.cabe).toBe(true);
    expect(p.totalUsd).toBeLessThanOrEqual(0.5);
    expect(p.totalUsd).toBeGreaterThan(0.35);
    // estimativa típica ao preço do Opus 5.5, muito abaixo da reserva
    expect(p.estimadoUsd).toBeLessThan(0.1);
  });

  it("dados enormes do utilizador → recusado antes de chamar a IA", () => {
    const e = entradaCopywriter();
    e.produto = { ...e.produto, provas: "x".repeat(40_000) };
    const tc = tokensDoPedido(instrucoesCopywriter(e));
    const p = planearReserva(tc, 5_000);
    expect(p.cabe).toBe(false);
  });
});

describe("estimativa de tokens", () => {
  it("1 token por 3 caracteres, por excesso", () => {
    expect(estimarTokens("")).toBe(0);
    expect(estimarTokens("abc")).toBe(1);
    expect(estimarTokens("abcd")).toBe(2);
    expect(estimarTokens("😀😀😀")).toBe(1);
  });

  it("o conteúdo máximo é válido e é o pior caso", () => {
    expect(validarConteudoCopy(conteudoMaximo())).toBeNull();
  });
});
