import { describe, expect, it } from "vitest";
import { linhaParaOferta, linhaParaProduto, mensagemDeErro, ofertaParaLinha, produtoParaLinha } from "@/lib/supabase/mapeamento";
import { ofertaDeTeste, produtoDeTeste } from "@/lib/teste-utils";

describe("produtoParaLinha / linhaParaProduto", () => {
  it("ida e volta devolve o mesmo produto (físico)", () => {
    const produto = produtoDeTeste({ linkFonte: "https://exemplo.ao/p", provas: "Vídeos de clientes" });
    const resultado = linhaParaProduto(produtoParaLinha(produto));
    expect(resultado).toEqual({ ok: true, valor: produto });
  });

  it("ida e volta de infoproduto sem custos físicos", () => {
    const produto = produtoDeTeste({
      tipo: "infoproduto",
      custoProduto: undefined,
      custoEntrega: undefined,
      taxaEntregaEfetiva: undefined,
      comissaoPercent: 50
    });
    const linha = produtoParaLinha(produto);
    expect(linha.custo_produto).toBeNull();
    expect(linha.comissao_percent).toBe(50);
    const resultado = linhaParaProduto(linha);
    expect(resultado.ok && resultado.valor.comissaoPercent).toBe(50);
    expect(resultado.ok && resultado.valor.custoProduto).toBeUndefined();
  });

  it("aceita valores numeric que chegam como texto", () => {
    const linha = { ...produtoParaLinha(produtoDeTeste()), preco_venda: "15000.00", custo_produto: "5000.00", taxa_entrega_efetiva: "70.00" };
    const resultado = linhaParaProduto(linha);
    expect(resultado.ok && resultado.valor.precoVenda).toBe(15000);
    expect(resultado.ok && resultado.valor.custoProduto).toBe(5000);
  });

  it("normaliza as datas do Postgres para o formato ISO com Z", () => {
    const linha = { ...produtoParaLinha(produtoDeTeste()), criado_em: "2026-12-12T10:00:00+00:00", atualizado_em: "2026-12-12T11:00:00.5+01:00" };
    const resultado = linhaParaProduto(linha);
    expect(resultado.ok && resultado.valor.criadoEm).toBe("2026-12-12T10:00:00.000Z");
    expect(resultado.ok && resultado.valor.atualizadoEm).toBe("2026-12-12T10:00:00.500Z");
  });

  it("rejeita linhas inválidas em vez de as mostrar", () => {
    const linha = { ...produtoParaLinha(produtoDeTeste()), tipo: "outro" };
    expect(linhaParaProduto(linha).ok).toBe(false);
  });
});

describe("mensagemDeErro", () => {
  it("falha de rede", () => {
    expect(mensagemDeErro(new TypeError("Failed to fetch"))).toMatch(/Sem ligação/);
  });
  it("sessão expirada", () => {
    expect(mensagemDeErro({ code: "PGRST301", message: "JWT expired" })).toMatch(/sessão expirou/);
  });
  it("bloqueio do RLS", () => {
    expect(mensagemDeErro({ code: "42501", message: "new row violates row-level security policy" })).toMatch(/Sem permissão/);
  });
  it("check da base", () => {
    expect(mensagemDeErro({ code: "23514", message: "violates check constraint" })).toMatch(/fora dos limites/);
  });
  it("outros erros mostram o texto original", () => {
    expect(mensagemDeErro(new Error("algo estranho"))).toBe("Erro inesperado: algo estranho");
  });
});

describe("ofertaParaLinha / linhaParaOferta", () => {
  it("ida e volta devolve a mesma oferta", () => {
    const oferta = ofertaDeTeste({ bonus: "Touca", mensagemWhatsapp: "Quero o kit" });
    expect(linhaParaOferta(ofertaParaLinha(oferta))).toEqual({ ok: true, valor: oferta });
  });

  it("preço numeric em texto e datas do Postgres", () => {
    const linha = { ...ofertaParaLinha(ofertaDeTeste()), preco_oferta: "25000.00", criado_em: "2026-12-12T10:00:00+00:00" };
    const r = linhaParaOferta(linha);
    expect(r.ok && r.valor.precoOferta).toBe(25000);
    expect(r.ok && r.valor.criadoEm).toBe("2026-12-12T10:00:00.000Z");
  });

  it("rejeita linhas inválidas", () => {
    expect(linhaParaOferta({ ...ofertaParaLinha(ofertaDeTeste()), angulo: "outro" }).ok).toBe(false);
  });
});
