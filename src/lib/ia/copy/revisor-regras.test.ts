import { describe, expect, it } from "vitest";
import { CONTEXTO_PADRAO } from "@/lib/ia/copy/contexto";
import type { ConteudoCopy } from "@/lib/ia/copy/esquemas";
import {
  aplicarRegras,
  extrairValoresMonetarios,
  precosPermitidos,
  totalFalhas,
  type EntradaRegras
} from "@/lib/ia/copy/revisor-regras";

function conteudo(extra: Partial<ConteudoCopy> = {}): ConteudoCopy {
  return {
    versaoEsquema: 1,
    headlines: ["Leve 2 por 25 000 Kz", "Entrega rápida em Luanda", "Pague só na entrega"],
    anuncioCurto: "Kit com 2 unidades por 25.000 Kz. Cada uma sai a 12 500 Kz.",
    anuncioLongo: "Garanta já o seu kit. Preço total: 25 000,00 Kz.",
    mensagemWhatsapp: "Olá, quero o kit de 2.",
    objecoes: [
      { objecao: "É caro", resposta: "São 12 500 Kz por unidade." },
      { objecao: "Demora?", resposta: "Entregamos em 48 horas." },
      { objecao: "E se não gostar?", resposta: "Fale connosco pelo WhatsApp." }
    ],
    ...extra
  };
}

function entrada(extra: Partial<EntradaRegras> = {}): EntradaRegras {
  return {
    conteudo: conteudo(),
    tipoProduto: "fisico",
    palavrasProibidas: [],
    precoOferta: 25000,
    quantidade: 2,
    contexto: CONTEXTO_PADRAO,
    ...extra
  };
}

describe("T4 — Revisor camada 1", () => {
  it("texto limpo passa (0 falhas)", () => {
    const r = aplicarRegras(entrada());
    expect(r).toEqual({ termosRisco: [], palavrasProibidasMarca: [], precosDivergentes: [] });
    expect(totalFalhas(r)).toBe(0);
  });

  it("termo de risco reprova, com o campo", () => {
    const r = aplicarRegras(entrada({ conteudo: conteudo({ anuncioCurto: "Resultados garantidos em 7 dias." }) }));
    expect(r.termosRisco).toHaveLength(1);
    expect(r.termosRisco[0]).toMatchObject({ campo: "anuncioCurto", encontrado: "Resultados garantidos" });
  });

  it("suplemento usa as regras extra", () => {
    const c = conteudo({ anuncioLongo: "Um tratamento natural." });
    expect(aplicarRegras(entrada({ conteudo: c, tipoProduto: "fisico" })).termosRisco).toHaveLength(0);
    expect(aplicarRegras(entrada({ conteudo: c, tipoProduto: "suplemento" })).termosRisco[0]?.campo).toBe("anuncioLongo");
  });

  it("palavra proibida reprova (sem distinguir maiúsculas nem acentos)", () => {
    const c = conteudo({ headlines: ["O MAIS BARATO de Luanda", "b", "c"] });
    const r = aplicarRegras(entrada({ conteudo: c, palavrasProibidas: ["barato", "  ", "baráto"] }));
    expect(r.palavrasProibidasMarca).toEqual([
      { campo: "headlines[0]", palavra: "barato" },
      { campo: "headlines[0]", palavra: "baráto" }
    ]);
  });

  it("palavra proibida só como palavra inteira", () => {
    const c = conteudo({ headlines: ["Baratíssimo", "b", "c"] });
    expect(aplicarRegras(entrada({ conteudo: c, palavrasProibidas: ["barato"] })).palavrasProibidasMarca).toEqual([]);
  });

  it("palavra proibida com vários termos e na resposta de uma objeção", () => {
    const c = conteudo();
    c.objecoes[1] = { objecao: "Demora?", resposta: "Temos preço baixo garantido." };
    const r = aplicarRegras(entrada({ conteudo: c, palavrasProibidas: ["preço baixo"] }));
    expect(r.palavrasProibidasMarca).toEqual([{ campo: "objecoes[1].resposta", palavra: "preço baixo" }]);
  });

  it("preço divergente reprova e indica o esperado formatado", () => {
    const c = conteudo({ anuncioCurto: "Antes 40 000 Kz, agora só 25 000 Kz." });
    const r = aplicarRegras(entrada({ conteudo: c }));
    expect(r.precosDivergentes).toEqual([
      { campo: "anuncioCurto", encontrado: "40 000 Kz", esperado: "25 000 Kz ou 12 500 Kz" }
    ]);
  });

  it("preço com símbolo antes do número e em AOA", () => {
    const c = conteudo({ anuncioCurto: "Kz 30 000 ou 30000 AOA" });
    expect(aplicarRegras(entrada({ conteudo: c })).precosDivergentes.map((f) => f.encontrado)).toEqual([
      "Kz 30 000",
      "30000 AOA"
    ]);
  });

  it("números sem moeda não são preços", () => {
    const c = conteudo({ anuncioCurto: "Entrega em 48 horas, 2 unidades, 100% original." });
    expect(aplicarRegras(entrada({ conteudo: c })).precosDivergentes).toEqual([]);
  });
});

describe("extrairValoresMonetarios", () => {
  it.each([
    ["12 500 Kz", 12500],
    ["12.500 Kz", 12500],
    ["12500Kz", 12500],
    ["12\u00a0500 Kz", 12500],
    ["12\u202f500,50 Kz", 12500.5],
    ["1 250 000 kwanzas", 1250000],
    ["Kz 9 900", 9900],
    ["9 900 kz", 9900]
  ])("%s → %d", (texto, valor) => {
    expect(extrairValoresMonetarios(texto, CONTEXTO_PADRAO).map((v) => v.valor)).toEqual([valor]);
  });

  it("não confunde palavras que começam por kz", () => {
    expect(extrairValoresMonetarios("500 kzs", CONTEXTO_PADRAO)).toEqual([]);
  });
});

describe("precosPermitidos", () => {
  it("quantidade 1 → só o total", () => expect(precosPermitidos(9900, 1)).toEqual([9900]));
  it("quantidade 3 → total, unidade com cêntimos e arredondada", () =>
    expect(precosPermitidos(10000, 3)).toEqual([10000, 3333.33, 3333]));
});
