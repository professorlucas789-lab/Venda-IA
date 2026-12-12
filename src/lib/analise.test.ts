import { describe, expect, it } from "vitest";
import {
  analisarProduto,
  calcularCpaMaximo,
  calcularMargem,
  calcularScore,
  decisaoPorScore,
  notaDaMargem,
  pesosPorTipo
} from "@/lib/analise";
import { produtoDeTeste } from "@/lib/teste-utils";
import type { CriterioScore, Nota } from "@/types";

const TODAS_A = (nota: Nota): Record<CriterioScore, Nota> => ({
  margem: nota,
  procura: nota,
  dor: nota,
  criativo: nota,
  concorrencia: nota,
  riscoPoliticas: nota,
  riscoLogistico: nota
});

describe("margem e CPA máximo — produto físico", () => {
  it("calcula margem = preço − custo − entrega", () => {
    expect(calcularMargem(produtoDeTeste())).toBe(8_000);
  });

  it("calcula CPA máximo com a taxa de 70%", () => {
    expect(calcularCpaMaximo(produtoDeTeste())).toBe(5_600);
  });

  it("usa 70% quando a taxa de entrega não está definida", () => {
    expect(calcularCpaMaximo(produtoDeTeste({ taxaEntregaEfetiva: undefined }))).toBe(5_600);
  });

  it("dá CPA máximo 0 quando a margem é negativa", () => {
    const produto = produtoDeTeste({ precoVenda: 6_000 });
    expect(calcularMargem(produto)).toBe(-1_000);
    expect(calcularCpaMaximo(produto)).toBe(0);
  });
});

describe("margem e CPA máximo — suplemento", () => {
  const suplemento = (alteracoes = {}) => produtoDeTeste({ tipo: "suplemento", ...alteracoes });

  it("exemplo do PRD: 15.000 − 5.000 − 2.000 = 8.000 e CPA 5.600", () => {
    expect(calcularMargem(suplemento())).toBe(8_000);
    expect(calcularCpaMaximo(suplemento())).toBe(5_600);
  });

  it("respeita uma taxa de entrega diferente (50%)", () => {
    expect(calcularCpaMaximo(suplemento({ taxaEntregaEfetiva: 50 }))).toBe(4_000);
  });

  it("aceita custo de entrega zero", () => {
    const produto = suplemento({ precoVenda: 10_000, custoProduto: 3_000, custoEntrega: 0 });
    expect(calcularMargem(produto)).toBe(7_000);
    expect(calcularCpaMaximo(produto)).toBe(4_900);
  });
});

describe("margem e CPA máximo — infoproduto", () => {
  const info = (alteracoes = {}) =>
    produtoDeTeste({
      tipo: "infoproduto",
      custoProduto: undefined,
      custoEntrega: undefined,
      taxaEntregaEfetiva: undefined,
      comissaoPercent: 40,
      precoVenda: 20_000,
      ...alteracoes
    });

  it("calcula margem = preço × comissão", () => {
    expect(calcularMargem(info())).toBe(8_000);
  });

  it("CPA máximo é igual à margem (não há entrega física)", () => {
    expect(calcularCpaMaximo(info())).toBe(8_000);
  });

  it("ignora custos e taxa de entrega mesmo que venham preenchidos", () => {
    const produto = info({ custoProduto: 9_999, custoEntrega: 9_999, taxaEntregaEfetiva: 10 });
    expect(calcularMargem(produto)).toBe(8_000);
    expect(calcularCpaMaximo(produto)).toBe(8_000);
  });

  it("arredonda comissões com decimais", () => {
    expect(calcularMargem(info({ precoVenda: 9_990, comissaoPercent: 33.3 }))).toBe(3_326.67);
  });
});

describe("nota da margem (PRD 5.2)", () => {
  it.each([
    [1_900, 1],
    [2_000, 2],
    [3_499, 2],
    [3_500, 3],
    [5_000, 4],
    [6_500, 5],
    [-500, 1]
  ])("margem %i em preço 10.000 dá nota %i", (margem, nota) => {
    expect(notaDaMargem(margem, 10_000)).toBe(nota);
  });

  it("preço zero dá nota 1 (sem divisão por zero)", () => {
    expect(notaDaMargem(100, 0)).toBe(1);
  });
});

describe("pesos e score (PRD 4.2 e 5.3)", () => {
  it("os pesos somam 100% em todos os tipos", () => {
    for (const tipo of ["fisico", "suplemento", "infoproduto"] as const) {
      const soma = Object.values(pesosPorTipo(tipo)).reduce((a, b) => a + b, 0);
      expect(soma).toBeCloseTo(1, 10);
    }
  });

  it("no infoproduto o risco logístico tem peso 0 e passa para a procura", () => {
    const pesos = pesosPorTipo("infoproduto");
    expect(pesos.riscoLogistico).toBe(0);
    expect(pesos.procura).toBeCloseTo(0.25, 10);
  });

  it("todas as notas a 5 dão 100 e todas a 1 dão 0", () => {
    const pesos = pesosPorTipo("fisico");
    expect(calcularScore(TODAS_A(5), pesos)).toBe(100);
    expect(calcularScore(TODAS_A(1), pesos)).toBe(0);
    expect(calcularScore(TODAS_A(3), pesos)).toBe(50);
  });

  it("calcula uma média ponderada concreta", () => {
    // margem 5 (0,25) + procura 4 (0,20) + restantes 3 (0,55) = 1,25 + 0,8 + 1,65 = 3,7 → (3,7−1)/4 = 67,5 → 68
    const notas = { ...TODAS_A(3), margem: 5 as Nota, procura: 4 as Nota };
    expect(calcularScore(notas, pesosPorTipo("fisico"))).toBe(68);
  });

  it("no infoproduto, mudar o risco logístico não altera o score", () => {
    const pesos = pesosPorTipo("infoproduto");
    const comUm = calcularScore({ ...TODAS_A(4), riscoLogistico: 1 }, pesos);
    const comCinco = calcularScore({ ...TODAS_A(4), riscoLogistico: 5 }, pesos);
    expect(comUm).toBe(comCinco);
  });

  it.each([
    [100, "testar"],
    [70, "testar"],
    [69, "rever"],
    [50, "rever"],
    [49, "descartar"],
    [0, "descartar"]
  ])("score %i sugere %s", (score, decisao) => {
    expect(decisaoPorScore(score)).toBe(decisao);
  });
});

describe("bloqueios e avisos (PRD 5.4)", () => {
  const excelente = { procura: 5, dor: 5, criativo: 5, concorrencia: 5, riscoPoliticas: 5, riscoLogistico: 5 } as const;

  it("margem negativa força 'descartar' mesmo com notas máximas", () => {
    const analise = analisarProduto(produtoDeTeste({ precoVenda: 6_000, avaliacao: excelente }));
    expect(analise.decisao).toBe("descartar");
    expect(analise.alertas).toContainEqual(expect.objectContaining({ tipo: "bloqueio" }));
  });

  it("margem zero também é bloqueio", () => {
    const analise = analisarProduto(produtoDeTeste({ precoVenda: 7_000 }));
    expect(analise.margem).toBe(0);
    expect(analise.decisao).toBe("descartar");
  });

  it("avisa quando o CPA máximo fica abaixo de 1.000 Kz, sem mudar a decisão", () => {
    const produto = produtoDeTeste({ precoVenda: 8_000, avaliacao: excelente }); // margem 1.000, CPA 700
    const analise = analisarProduto(produto);
    expect(analise.cpaMaximo).toBe(700);
    expect(analise.alertas).toContainEqual(expect.objectContaining({ tipo: "aviso" }));
    expect(analise.decisao).not.toBe("descartar");
  });

  it("avisa sobre políticas Meta num suplemento com risco 1", () => {
    const analise = analisarProduto(
      produtoDeTeste({ tipo: "suplemento", avaliacao: { ...excelente, riscoPoliticas: 1 } })
    );
    expect(analise.alertas.some((a) => a.mensagem.includes("Meta"))).toBe(true);
  });

  it("não mostra o aviso de políticas num produto físico com risco 1", () => {
    const analise = analisarProduto(produtoDeTeste({ avaliacao: { ...excelente, riscoPoliticas: 1 } }));
    expect(analise.alertas.some((a) => a.mensagem.includes("Meta"))).toBe(false);
  });

  it("produto saudável não tem alertas e tem a decisão do score", () => {
    const analise = analisarProduto(produtoDeTeste({ avaliacao: excelente }));
    expect(analise.alertas).toEqual([]);
    expect(analise.decisao).toBe("testar");
  });
});
