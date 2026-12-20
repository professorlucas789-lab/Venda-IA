// Verificação financeira antes da IA (contrato MVP-1A, 6.1; D-1B-2: determinística, sem IA).
// Usa as funções puras já testadas, sem as alterar. Custo: zero.

import { calcularEconomiaOferta } from "@/lib/oferta";
import type { Oferta, Produto } from "@/types";

export const MENSAGEM_PREJUIZO =
  "Esta oferta dá prejuízo em cada venda. Ajuste o preço ou os custos antes de gerar textos.";

export const AVISO_SUPLEMENTO =
  "Suplemento com risco de políticas alto: o Revisor aplica as regras mais rigorosas.";

export type VerificacaoFinanceira = { bloqueio: string | null; avisos: string[] };

export function verificarOferta(produto: Produto, oferta: Pick<Oferta, "precoOferta" | "quantidade">): VerificacaoFinanceira {
  const economia = calcularEconomiaOferta(produto, oferta);
  if (economia.margem <= 0) return { bloqueio: MENSAGEM_PREJUIZO, avisos: [] };
  const avisos = economia.alertas.filter((a) => a.tipo === "aviso").map((a) => a.mensagem);
  if (produto.tipo === "suplemento" && produto.avaliacao.riscoPoliticas === 1) avisos.push(AVISO_SUPLEMENTO);
  return { bloqueio: null, avisos };
}
