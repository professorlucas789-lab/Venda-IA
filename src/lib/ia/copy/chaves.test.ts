import { describe, expect, it } from "vitest";
import { chaveDerivada } from "@/lib/ia/copy/chaves";

const CHAVE = "33333333-3333-4333-8333-333333333333";
const UUID_V8 = /^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("chaveDerivada", () => {
  it("é determinística e não distingue maiúsculas", () => {
    expect(chaveDerivada(CHAVE, "copywriter")).toBe(chaveDerivada(CHAVE, "copywriter"));
    expect(chaveDerivada(CHAVE.toUpperCase(), "revisor")).toBe(chaveDerivada(CHAVE, "revisor"));
  });

  it("gera um UUID v8 válido, diferente por papel e diferente da chave do clique", () => {
    const k = (["copywriter", "revisor", "correcao"] as const).map((p) => chaveDerivada(CHAVE, p));
    for (const c of k) expect(c).toMatch(UUID_V8);
    expect(new Set([...k, CHAVE]).size).toBe(4);
  });

  it("chaves de clique diferentes dão chaves derivadas diferentes", () => {
    expect(chaveDerivada(CHAVE, "copywriter")).not.toBe(chaveDerivada("44444444-4444-4444-8444-444444444444", "copywriter"));
  });
});
