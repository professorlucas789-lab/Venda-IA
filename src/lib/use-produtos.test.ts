import { beforeEach, describe, expect, it, vi } from "vitest";
import { produtoParaLinha } from "@/lib/supabase/mapeamento";
import { produtoDeTeste } from "@/lib/teste-utils";

// Cliente Supabase simulado: regista cada chamada da cadeia from().update().eq().select().maybeSingle().
const chamadas: { metodo: string; args: unknown[] }[] = [];
let resposta: { data: unknown; error: unknown } = { data: null, error: null };

function cadeia() {
  const registar =
    (metodo: string) =>
    (...args: unknown[]) => {
      chamadas.push({ metodo, args });
      return objeto;
    };
  const objeto = {
    from: registar("from"),
    update: registar("update"),
    eq: registar("eq"),
    select: registar("select"),
    maybeSingle: (...args: unknown[]) => {
      chamadas.push({ metodo: "maybeSingle", args });
      return Promise.resolve(resposta);
    }
  };
  return objeto;
}

vi.mock("@/lib/supabase/cliente", () => ({ clienteSupabase: () => cadeia() }));

const { mudarEstado } = await import("@/lib/use-produtos");

describe("mudarEstado (E-a, ET8)", () => {
  beforeEach(() => {
    chamadas.length = 0;
    resposta = { data: null, error: null };
  });

  it("envia só o estado: a data de atualização fica a cargo da base", async () => {
    const produto = produtoDeTeste({ estado: "em_analise" });
    resposta = { data: { ...produtoParaLinha(produto), atualizado_em: "2026-12-19T10:00:00+00:00" }, error: null };

    await mudarEstado(produto.id, "em_analise");

    const update = chamadas.find((c) => c.metodo === "update");
    expect(update?.args[0]).toEqual({ estado: "em_analise" });
    expect(chamadas.find((c) => c.metodo === "eq")?.args).toEqual(["id", produto.id]);
    expect(chamadas.some((c) => c.metodo === "select")).toBe(true);
  });

  it("devolve a linha gravada pela base, com a data da base", async () => {
    const produto = produtoDeTeste({ estado: "aprovado" });
    resposta = { data: { ...produtoParaLinha(produto), atualizado_em: "2026-12-19T10:00:00+00:00" }, error: null };

    const atualizado = await mudarEstado(produto.id, "aprovado");

    expect(atualizado.estado).toBe("aprovado");
    expect(atualizado.atualizadoEm).toBe("2026-12-19T10:00:00.000Z");
  });

  it("sem linha devolvida (apagado ou sem acesso) → erro claro", async () => {
    resposta = { data: null, error: null };
    await expect(mudarEstado("inexistente", "descartado")).rejects.toThrow(/Produto não encontrado/);
  });

  it("erro da base → mensagem em português", async () => {
    resposta = { data: null, error: new TypeError("Failed to fetch") };
    await expect(mudarEstado("p1", "descartado")).rejects.toThrow(/Sem ligação/);
  });
});
