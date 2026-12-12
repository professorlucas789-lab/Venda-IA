import type { Alerta, Analise, CriterioScore, Decisao, Nota, Produto, TipoProduto } from "@/types";

/** Taxa de entrega efetiva padrão (PRD 5.2): 7 em cada 10 pedidos são pagos. */
export const TAXA_ENTREGA_PADRAO = 70;

/** Abaixo deste CPA máximo, a margem é curta demais para anúncios pagos (PRD 5.4). */
export const CPA_MINIMO_VIAVEL = 1_000;

export const LIMIAR_TESTAR = 70;
export const LIMIAR_REVER = 50;

const PESOS_BASE: Record<CriterioScore, number> = {
  margem: 0.25,
  procura: 0.2,
  dor: 0.15,
  criativo: 0.15,
  concorrencia: 0.1,
  riscoPoliticas: 0.1,
  riscoLogistico: 0.05
};

/** Nos infoprodutos não há logística: o peso do risco logístico passa para a procura (PRD 4.2). */
const PESOS_INFOPRODUTO: Record<CriterioScore, number> = {
  ...PESOS_BASE,
  procura: PESOS_BASE.procura + PESOS_BASE.riscoLogistico,
  riscoLogistico: 0
};

export function pesosPorTipo(tipo: TipoProduto): Record<CriterioScore, number> {
  return tipo === "infoproduto" ? PESOS_INFOPRODUTO : PESOS_BASE;
}

/** Arredonda a 2 casas para evitar ruído de vírgula flutuante (ex.: 0,1 + 0,2). */
function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/** PRD 5.1 */
export function calcularMargem(produto: Produto): number {
  if (produto.tipo === "infoproduto") {
    return arredondar((produto.precoVenda * (produto.comissaoPercent ?? 0)) / 100);
  }
  return arredondar(produto.precoVenda - (produto.custoProduto ?? 0) - (produto.custoEntrega ?? 0));
}

/** PRD 5.2. Com margem negativa, o CPA máximo é 0: não há valor a pagar por anúncios. */
export function calcularCpaMaximo(produto: Produto, margem = calcularMargem(produto)): number {
  if (margem <= 0) return 0;
  if (produto.tipo === "infoproduto") return margem;
  const taxa = produto.taxaEntregaEfetiva ?? TAXA_ENTREGA_PADRAO;
  return arredondar((margem * taxa) / 100);
}

/** PRD 5.2: nota da margem pela percentagem sobre o preço de venda. */
export function notaDaMargem(margem: number, precoVenda: number): Nota {
  if (precoVenda <= 0) return 1;
  const percent = margem / precoVenda;
  if (percent >= 0.65) return 5;
  if (percent >= 0.5) return 4;
  if (percent >= 0.35) return 3;
  if (percent >= 0.2) return 2;
  return 1;
}

/** PRD 5.3: média ponderada (1 a 5) convertida para 0 a 100. */
export function calcularScore(notas: Record<CriterioScore, Nota>, pesos: Record<CriterioScore, number>): number {
  const criterios = Object.keys(pesos) as CriterioScore[];
  const media = criterios.reduce((soma, criterio) => soma + notas[criterio] * pesos[criterio], 0);
  return Math.round(((media - 1) / 4) * 100);
}

export function decisaoPorScore(score: number): Decisao {
  if (score >= LIMIAR_TESTAR) return "testar";
  if (score >= LIMIAR_REVER) return "rever";
  return "descartar";
}

export function analisarProduto(produto: Produto): Analise {
  const margem = calcularMargem(produto);
  const cpaMaximo = calcularCpaMaximo(produto, margem);
  const pesos = pesosPorTipo(produto.tipo);
  const notas: Record<CriterioScore, Nota> = {
    margem: notaDaMargem(margem, produto.precoVenda),
    ...produto.avaliacao
  };
  const score = calcularScore(notas, pesos);

  // PRD 5.4: bloqueios e avisos sobrepõem-se ao score.
  const alertas: Alerta[] = [];
  let decisao = decisaoPorScore(score);

  if (margem <= 0) {
    alertas.push({ tipo: "bloqueio", mensagem: "Prejuízo em cada venda: a margem é zero ou negativa." });
    decisao = "descartar";
  } else if (cpaMaximo < CPA_MINIMO_VIAVEL) {
    alertas.push({ tipo: "aviso", mensagem: "Margem demasiado curta para anúncios pagos: CPA máximo abaixo de 1.000 Kz." });
  }

  if (produto.tipo === "suplemento" && produto.avaliacao.riscoPoliticas === 1) {
    alertas.push({
      tipo: "aviso",
      mensagem:
        "Alta probabilidade de anúncio reprovado na Meta. Rever alegações (cura, perda de peso garantida, etc.)."
    });
  }

  return {
    margem,
    margemPercent: produto.precoVenda > 0 ? margem / produto.precoVenda : 0,
    cpaMaximo,
    notas,
    pesos,
    score,
    decisao,
    alertas
  };
}
