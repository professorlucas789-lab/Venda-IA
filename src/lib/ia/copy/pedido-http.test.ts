import { describe, expect, it } from "vitest";
import { COMENTARIO_MAX, idValido, lerDecisao, lerPedidoGeracao } from "@/lib/ia/copy/pedido-http";

const CHAVE = "33333333-3333-4333-8333-333333333333";
const GRUPO = "55555555-5555-4555-8555-555555555555";

describe("lerPedidoGeracao", () => {
  it("primeira geração: motivo inicial por omissão", () => {
    expect(lerPedidoGeracao({ oferta_id: " o1 ", chave_idempotencia: CHAVE.toUpperCase() })).toEqual({
      ok: true,
      valor: { ofertaId: "o1", chave: CHAVE, motivo: "inicial", grupoId: null, comentario: null }
    });
  });

  it("correção com grupo e comentário; nova tentativa com grupo", () => {
    expect(lerPedidoGeracao({ oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "correcao", grupo_id: GRUPO, comentario: " mais curto " }))
      .toMatchObject({ ok: true, valor: { motivo: "correcao", grupoId: GRUPO, comentario: "mais curto" } });
    expect(lerPedidoGeracao({ oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "nova_tentativa", grupo_id: GRUPO }))
      .toMatchObject({ ok: true, valor: { motivo: "nova_tentativa" } });
  });

  it.each([
    ["corpo não é objeto", null],
    ["lista", []],
    ["sem chave", { oferta_id: "o1" }],
    ["chave nula", { oferta_id: "o1", chave_idempotencia: "00000000-0000-0000-0000-000000000000" }],
    ["sem oferta", { chave_idempotencia: CHAVE }],
    ["oferta longa", { oferta_id: "x".repeat(101), chave_idempotencia: CHAVE }],
    ["motivo desconhecido", { oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "outro" }],
    ["correção sem grupo", { oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "correcao" }],
    ["inicial com grupo", { oferta_id: "o1", chave_idempotencia: CHAVE, grupo_id: GRUPO }],
    ["comentário fora da correção", { oferta_id: "o1", chave_idempotencia: CHAVE, comentario: "x" }],
    ["comentário longo", { oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "correcao", grupo_id: GRUPO, comentario: "x".repeat(COMENTARIO_MAX + 1) }],
    ["comentário não é texto", { oferta_id: "o1", chave_idempotencia: CHAVE, motivo: "correcao", grupo_id: GRUPO, comentario: 5 }]
  ])("recusa: %s", (_nome, corpo) => {
    expect(lerPedidoGeracao(corpo)).toMatchObject({ ok: false });
  });

  it("o user_id do corpo é ignorado", () => {
    const r = lerPedidoGeracao({ oferta_id: "o1", chave_idempotencia: CHAVE, user_id: "outro" });
    expect(r.ok && "userId" in r.valor).toBe(false);
  });
});

describe("lerDecisao", () => {
  it("aprovar sem comentário; corrigir e rejeitar com comentário e lembrar", () => {
    expect(lerDecisao({ decisao: "aprovar", chave_idempotencia: CHAVE })).toEqual({ ok: true, valor: { decisao: "aprovar", comentario: null, lembrar: false, chave: CHAVE } });
    expect(lerDecisao({ decisao: "corrigir", comentario: "x", lembrar: true, chave_idempotencia: CHAVE })).toMatchObject({ ok: true, valor: { lembrar: true } });
    expect(lerDecisao({ decisao: "rejeitar", comentario: "y", chave_idempotencia: CHAVE })).toMatchObject({ ok: true });
  });

  it.each([
    ["sem chave", { decisao: "aprovar" }],
    ["decisão desconhecida", { decisao: "apagar", chave_idempotencia: CHAVE }],
    ["corrigir sem comentário", { decisao: "corrigir", chave_idempotencia: CHAVE }],
    ["rejeitar com comentário vazio", { decisao: "rejeitar", comentario: "  ", chave_idempotencia: CHAVE }],
    ["lembrar ao aprovar", { decisao: "aprovar", lembrar: true, chave_idempotencia: CHAVE }],
    ["lembrar não booleano", { decisao: "corrigir", comentario: "x", lembrar: "sim", chave_idempotencia: CHAVE }]
  ])("recusa: %s", (_nome, corpo) => {
    expect(lerDecisao(corpo)).toMatchObject({ ok: false });
  });
});

describe("idValido", () => {
  it("só aceita UUID", () => {
    expect(idValido(GRUPO)).toBe(true);
    expect(idValido("abc")).toBe(false);
    expect(idValido(undefined)).toBe(false);
  });
});
