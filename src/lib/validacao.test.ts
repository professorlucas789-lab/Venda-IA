import { describe, expect, it } from "vitest";
import { lerNumero, validarDadosProduto, validarProduto } from "@/lib/validacao";
import { AVALIACAO_NEUTRA, produtoDeTeste } from "@/lib/teste-utils";
import type { Avaliacao } from "@/types";

const base = {
  nome: "Escova alisadora",
  tipo: "fisico",
  nicho: "beleza",
  precoVenda: "15000",
  custoProduto: "5000",
  custoEntrega: "2000",
  promessaPrincipal: "Cabelo liso em 10 minutos",
  publicoAlvo: "Mulheres 25–45 em Luanda",
  avaliacao: AVALIACAO_NEUTRA
};

describe("lerNumero (formato angolano)", () => {
  it.each([
    ["15000", 15_000],
    ["15 000", 15_000],
    ["15.000", 15_000],
    ["1.250.000,50", 1_250_000.5],
    ["12,5", 12.5],
    ["12.5", 12.5],
    [42, 42]
  ])("lê %s como %d", (entrada, esperado) => {
    expect(lerNumero(entrada)).toBe(esperado);
  });

  it("devolve undefined para vazio e NaN para texto", () => {
    expect(lerNumero("")).toBeUndefined();
    expect(lerNumero("   ")).toBeUndefined();
    expect(lerNumero("abc")).toBeNaN();
  });
});

describe("validarDadosProduto", () => {
  it("aceita um produto físico completo e aplica a taxa padrão de 70%", () => {
    const resultado = validarDadosProduto(base);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.valor.precoVenda).toBe(15_000);
      expect(resultado.valor.taxaEntregaEfetiva).toBe(70);
      expect(resultado.valor.estado).toBe("ideia");
    }
  });

  it("aponta todos os campos obrigatórios em falta", () => {
    const resultado = validarDadosProduto({});
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      for (const campo of ["nome", "tipo", "nicho", "precoVenda", "promessaPrincipal", "publicoAlvo"]) {
        expect(resultado.erros[campo]).toBeTruthy();
      }
    }
  });

  it("exige custos nos físicos e suplementos", () => {
    const resultado = validarDadosProduto({ ...base, tipo: "suplemento", custoProduto: "", custoEntrega: "" });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.erros.custoProduto).toBeTruthy();
      expect(resultado.erros.custoEntrega).toBeTruthy();
    }
  });

  it("exige comissão nos infoprodutos e dispensa custos e risco logístico", () => {
    const semComissao = validarDadosProduto({ ...base, tipo: "infoproduto", custoProduto: "", custoEntrega: "" });
    expect(semComissao.ok).toBe(false);

    const avaliacaoSemLogistica: Partial<Avaliacao> = { ...AVALIACAO_NEUTRA };
    delete avaliacaoSemLogistica.riscoLogistico;
    const valido = validarDadosProduto({
      ...base,
      tipo: "infoproduto",
      custoProduto: "",
      custoEntrega: "",
      comissaoPercent: "40",
      avaliacao: avaliacaoSemLogistica
    });
    expect(valido.ok).toBe(true);
    if (valido.ok) {
      expect(valido.valor.custoProduto).toBeUndefined();
      expect(valido.valor.taxaEntregaEfetiva).toBeUndefined();
      expect(valido.valor.comissaoPercent).toBe(40);
    }
  });

  it.each([
    ["precoVenda", "0"],
    ["precoVenda", "-100"],
    ["custoProduto", "-1"],
    ["taxaEntregaEfetiva", "0"],
    ["taxaEntregaEfetiva", "150"],
    ["linkFonte", "loja.com"],
    ["estado", "vendido"]
  ])("rejeita %s = %s", (campo, valor) => {
    const resultado = validarDadosProduto({ ...base, [campo]: valor });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erros[campo]).toBeTruthy();
  });

  it("rejeita notas fora de 1 a 5", () => {
    const resultado = validarDadosProduto({ ...base, avaliacao: { ...AVALIACAO_NEUTRA, procura: 7 } });
    expect(resultado.ok).toBe(false);
    if (!resultado.ok) expect(resultado.erros["avaliacao.procura"]).toBeTruthy();
  });

  it("lê notas vindas de campos de formulário com prefixo", () => {
    const semAvaliacao: Partial<typeof base> = { ...base };
    delete semAvaliacao.avaliacao;
    const campos = Object.fromEntries(Object.entries(AVALIACAO_NEUTRA).map(([k, v]) => [`avaliacao.${k}`, String(v)]));
    expect(validarDadosProduto({ ...semAvaliacao, ...campos }).ok).toBe(true);
  });
});

describe("validarProduto (registo completo)", () => {
  it("aceita um produto válido e mantém id e datas", () => {
    const produto = produtoDeTeste();
    const resultado = validarProduto(produto);
    expect(resultado).toEqual({ ok: true, valor: produto });
  });

  it("rejeita registos sem id ou que não são objetos", () => {
    expect(validarProduto({ ...produtoDeTeste(), id: "" }).ok).toBe(false);
    expect(validarProduto(null).ok).toBe(false);
    expect(validarProduto("texto").ok).toBe(false);
  });
});
