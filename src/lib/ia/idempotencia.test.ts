import { describe, expect, it } from "vitest";
import { lerChaveIdempotencia, novaChaveIdempotencia } from "@/lib/ia/idempotencia";

describe("chave de idempotência", () => {
  it("aceita um UUID e normaliza para minúsculas", () => {
    expect(lerChaveIdempotencia({ chave_idempotencia: "3F2504E0-4F89-41D3-9A0C-0305E82C3301" })).toBe("3f2504e0-4f89-41d3-9a0c-0305e82c3301");
  });
  it.each([
    [null],
    [undefined],
    ["texto"],
    [[]],
    [{}],
    [{ chave_idempotencia: "" }],
    [{ chave_idempotencia: 123 }],
    [{ chave_idempotencia: "não-é-uuid" }],
    [{ chave_idempotencia: "3f2504e0-4f89-41d3-9a0c-0305e82c330" }],
    [{ chave_idempotencia: "00000000-0000-0000-0000-000000000000" }],
    [{ chave_idempotencia: "3f2504e0-4f89-41d3-9a0c-0305e82c3301; drop table x" }]
  ])("recusa %j", (corpo) => {
    expect(lerChaveIdempotencia(corpo)).toBeNull();
  });
  it("gera chaves válidas e diferentes, com ou sem crypto.randomUUID", () => {
    const a = novaChaveIdempotencia();
    const b = novaChaveIdempotencia();
    expect(lerChaveIdempotencia({ chave_idempotencia: a })).toBe(a);
    expect(a).not.toBe(b);
    const semRandomUUID = { getRandomValues: <T extends ArrayBufferView | null>(x: T) => globalThis.crypto.getRandomValues(x as Uint8Array) as unknown as T };
    const c = novaChaveIdempotencia(semRandomUUID as Pick<Crypto, "getRandomValues">);
    expect(c).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});
