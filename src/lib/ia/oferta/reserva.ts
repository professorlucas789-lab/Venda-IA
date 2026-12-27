// Estimativa e reserva de uma proposta de oferta (plano MVP-1C, secção 5 e 1C1.5): uma só chamada,
// reservada ao preço conservador e nunca acima de $0,50.

import { arredondarUsd, calcularCustoUsd, custoReservaUsd, MODELO_PADRAO } from "@/lib/ia/custos";
import { LIMITES_USD } from "@/lib/ia/limites";

export const PROPOSTA_MAX_TOKENS = 4000;
export const PROPOSTA_EFFORT = "medium" as const;
/** Saída típica, só para a estimativa do botão (HIPÓTESE até medir na 1C4). */
export const SAIDA_TIPICA_PROPOSTA = 2200;

export type PlanoProposta = { reservaUsd: number; estimadoUsd: number; cabe: boolean; motivo: string | null };

export const MOTIVO_PROPOSTA_EXCEDIDA =
  "Os dados deste produto são demasiado longos para propor uma oferta dentro do limite de $0,50. Encurte a promessa, as provas ou as restrições.";

export function planearProposta(tokensEntrada: number): PlanoProposta {
  const reservaUsd = custoReservaUsd(tokensEntrada, PROPOSTA_MAX_TOKENS);
  const estimadoUsd = arredondarUsd(
    calcularCustoUsd({ modelo: MODELO_PADRAO, tokensEntrada, tokensSaida: SAIDA_TIPICA_PROPOSTA })
  );
  const cabe = reservaUsd <= LIMITES_USD.porExecucao;
  return { reservaUsd, estimadoUsd, cabe, motivo: cabe ? null : MOTIVO_PROPOSTA_EXCEDIDA };
}
