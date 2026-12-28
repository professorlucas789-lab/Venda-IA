import { beforeEach, describe, expect, it, vi } from "vitest";

const { maybeSingle, select, eq, from } = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const eq = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  const from = vi.fn(() => ({ select }));
  return { maybeSingle, select, eq, from };
});
vi.mock("@/lib/supabase/cliente", () => ({ clienteSupabase: () => ({ from }) }));

import { lerGravacaoDaOferta } from "@/components/ia/textos-ia";

describe("lerGravacaoDaOferta", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lê só a data da oferta pedida", async () => {
    maybeSingle.mockResolvedValue({ data: { atualizado_em: "2026-12-22T09:00:00+00:00" }, error: null });
    expect(await lerGravacaoDaOferta("o1")).toBe("2026-12-22T09:00:00+00:00");
    expect(from).toHaveBeenCalledWith("ofertas");
    expect(select).toHaveBeenCalledWith("atualizado_em");
    expect(eq).toHaveBeenCalledWith("id", "o1");
  });

  it("erro da base, oferta inexistente ou falha de rede: null (desconhecido), sem rebentar", async () => {
    maybeSingle.mockResolvedValueOnce({ data: null, error: { message: "x" } });
    expect(await lerGravacaoDaOferta("o1")).toBeNull();
    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    expect(await lerGravacaoDaOferta("o1")).toBeNull();
    maybeSingle.mockRejectedValueOnce(new Error("sem rede"));
    expect(await lerGravacaoDaOferta("o1")).toBeNull();
  });
});
