import { describe, expect, it } from "vitest";
import { criarExportacao, lerProdutos, mesclarProdutos, nomeFicheiroExportacao } from "@/lib/armazenamento";
import { ofertaDeTeste, produtoDeTeste } from "@/lib/teste-utils";

describe("exportação e importação JSON", () => {
  it("o que se exporta volta igual ao importar", () => {
    const produtos = [
      produtoDeTeste({ id: "a" }),
      produtoDeTeste({
        id: "b",
        tipo: "infoproduto",
        custoProduto: undefined,
        custoEntrega: undefined,
        taxaEntregaEfetiva: undefined,
        comissaoPercent: 50
      })
    ];
    const texto = JSON.stringify(criarExportacao(produtos));
    expect(lerProdutos(texto)).toEqual({ produtos, ofertas: [], invalidos: [] });
  });

  it("aceita também uma lista simples de produtos", () => {
    const produtos = [produtoDeTeste()];
    expect(lerProdutos(JSON.stringify(produtos)).produtos).toEqual(produtos);
  });

  it("lança erro claro para JSON inválido ou formato desconhecido", () => {
    expect(() => lerProdutos("{ isto não é json")).toThrow("JSON válido");
    expect(() => lerProdutos('{"outra": 1}')).toThrow("Formato não reconhecido");
  });

  it("aproveita os registos válidos e reporta os inválidos e os ids repetidos", () => {
    const texto = JSON.stringify([
      produtoDeTeste({ id: "a" }),
      { ...produtoDeTeste({ id: "b" }), precoVenda: -5 },
      produtoDeTeste({ id: "a" })
    ]);
    const resultado = lerProdutos(texto);
    expect(resultado.produtos.map((p) => p.id)).toEqual(["a"]);
    expect(resultado.invalidos.map((i) => i.indice)).toEqual([1, 2]);
  });

  it("gera um nome de ficheiro com a data", () => {
    expect(nomeFicheiroExportacao(new Date("2026-12-12T08:00:00Z"))).toBe("vendaflow-produtos-2026-12-12.json");
  });
});

describe("mesclarProdutos", () => {
  const antigo = produtoDeTeste({ id: "a", nome: "Antigo", atualizadoEm: "2026-12-01T00:00:00.000Z" });
  const recente = produtoDeTeste({ id: "a", nome: "Recente", atualizadoEm: "2026-12-10T00:00:00.000Z" });

  it("acrescenta produtos novos", () => {
    const resultado = mesclarProdutos([antigo], [produtoDeTeste({ id: "b" })]);
    expect(resultado.produtos).toHaveLength(2);
    expect(resultado.novos).toBe(1);
  });

  it("com o mesmo id, fica a versão mais recente", () => {
    expect(mesclarProdutos([antigo], [recente]).produtos[0].nome).toBe("Recente");
    const resultado = mesclarProdutos([recente], [antigo]);
    expect(resultado.produtos[0].nome).toBe("Recente");
    expect(resultado.ignorados).toBe(1);
  });

  it("alterados lista só os novos e os mais recentes (repetir não reenvia nada)", () => {
    const novo = produtoDeTeste({ id: "b" });
    const resultado = mesclarProdutos([antigo], [recente, novo]);
    expect(resultado.alterados.map((p) => p.id).sort()).toEqual(["a", "b"]);
    const repetido = mesclarProdutos(resultado.produtos, [recente, novo]);
    expect(repetido.alterados).toHaveLength(0);
    expect(repetido.ignorados).toBe(2);
  });
});

describe("exportação com ofertas (formato v2)", () => {
  it("exporta e volta a ler produtos e ofertas", () => {
    const texto = JSON.stringify(criarExportacao([produtoDeTeste()], [ofertaDeTeste()]));
    const r = lerProdutos(texto);
    expect(r.produtos).toHaveLength(1);
    expect(r.ofertas).toEqual([ofertaDeTeste()]);
    expect(r.invalidos).toEqual([]);
  });

  it("ficheiros v1 (sem ofertas) continuam a funcionar", () => {
    const r = lerProdutos(JSON.stringify({ app: "VendaFlow", versao: 1, produtos: [produtoDeTeste()] }));
    expect(r.produtos).toHaveLength(1);
    expect(r.ofertas).toEqual([]);
  });

  it("rejeita ofertas sem produto no ficheiro e ofertas inválidas", () => {
    const texto = JSON.stringify({
      produtos: [produtoDeTeste()],
      ofertas: [ofertaDeTeste({ id: "o1" }), ofertaDeTeste({ id: "o2", produtoId: "outro" }), { id: "o3" }]
    });
    const r = lerProdutos(texto);
    expect(r.ofertas.map((o) => o.id)).toEqual(["o1"]);
    expect(r.invalidos).toHaveLength(2);
  });
});
