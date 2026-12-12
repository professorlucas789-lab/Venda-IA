import { calcularCpaMaximo, calcularMargem, CPA_MINIMO_VIAVEL } from "@/lib/analise";
import type { Alerta, EconomiaOferta, Oferta, Produto } from "@/types";

function arredondar(valor: number): number {
  return Math.round(valor * 100) / 100;
}

/**
 * Margem e CPA máximo da OFERTA (preço e quantidade próprios).
 * Físico/suplemento: custo = custo do produto × quantidade + UMA entrega.
 * Infoproduto: comissão sobre o preço da oferta (quantidade ignorada).
 * Reutiliza as regras do PRD 5.1/5.2 aplicadas a um "produto equivalente".
 */
export function calcularEconomiaOferta(
  produto: Produto,
  oferta: Pick<Oferta, "precoOferta" | "quantidade">
): EconomiaOferta {
  const infoproduto = produto.tipo === "infoproduto";
  const quantidade = infoproduto ? 1 : Math.max(1, Math.round(oferta.quantidade));
  const custoUnidades = infoproduto ? 0 : (produto.custoProduto ?? 0) * quantidade;
  const equivalente: Produto = { ...produto, precoVenda: oferta.precoOferta, custoProduto: custoUnidades };

  const margem = calcularMargem(equivalente);
  const cpaMaximo = calcularCpaMaximo(equivalente, margem);
  const custo = infoproduto ? arredondar(oferta.precoOferta - margem) : arredondar(custoUnidades + (produto.custoEntrega ?? 0));
  const precoPorUnidade = arredondar(oferta.precoOferta / quantidade);
  const descontoPorUnidade = produto.precoVenda > 0 ? 1 - precoPorUnidade / produto.precoVenda : 0;

  const alertas: Alerta[] = [];
  if (margem <= 0) {
    alertas.push({ tipo: "bloqueio", mensagem: "Prejuízo em cada venda: o preço da oferta não cobre os custos." });
  } else if (cpaMaximo < CPA_MINIMO_VIAVEL) {
    alertas.push({ tipo: "aviso", mensagem: `CPA máximo abaixo de ${CPA_MINIMO_VIAVEL} Kz: margem curta para anúncios pagos.` });
  }
  if (descontoPorUnidade < 0) {
    alertas.push({ tipo: "aviso", mensagem: "Cada unidade sai mais cara do que o preço normal do produto." });
  }

  return {
    custo,
    margem,
    margemPercent: oferta.precoOferta > 0 ? margem / oferta.precoOferta : 0,
    cpaMaximo,
    precoPorUnidade,
    descontoPorUnidade,
    alertas
  };
}

/** Número de WhatsApp da oferta mais recente (para pré-preencher a próxima). */
export function ultimoWhatsapp(ofertas: Pick<Oferta, "whatsapp" | "criadoEm">[]): string | undefined {
  let maisRecente: Pick<Oferta, "whatsapp" | "criadoEm"> | undefined;
  for (const oferta of ofertas) {
    if (!maisRecente || Date.parse(oferta.criadoEm) > Date.parse(maisRecente.criadoEm)) maisRecente = oferta;
  }
  return maisRecente?.whatsapp;
}

/** Texto completo de uma oferta, para procurar termos de risco da Meta. */
export function textoParaRevisao(partes: (string | undefined)[]): string {
  return partes.filter((p): p is string => Boolean(p && p.trim())).join("\n");
}
