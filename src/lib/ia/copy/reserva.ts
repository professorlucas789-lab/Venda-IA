// Estimativa e reserva de uma geração completa (contrato MVP-1A, 6.2 e 6.3; plano 1B2.4).
//
// - Reserva (autorizado): tokens de entrada estimados por excesso + `max_tokens`, ao preço
//   CONSERVADOR ($10 / $50 por milhão), que cobre um modelo de recurso.
// - A soma das reservas do Copywriter e do Revisor não pode passar de $0,50; cada uma também
//   respeita o limite por execução. Se não couber, a geração é recusada antes de qualquer chamada.
// - Estimativa (botão "≈ $0,08"): saída típica ao preço do modelo pedido.

import { arredondarUsd, calcularCustoUsd, custoReservaUsd, MODELO_PADRAO } from "@/lib/ia/custos";
import { LIMITES_USD } from "@/lib/ia/limites";
import { LIMITES_COPY, type ConteudoCopy } from "@/lib/ia/copy/esquemas";
import { instrucoesRevisor, type EntradaRevisor, type Instrucoes } from "@/lib/ia/copy/instrucoes";

export const COPYWRITER_MAX_TOKENS = 5000;
export const REVISOR_MAX_TOKENS = 2000;
export const COPYWRITER_EFFORT = "medium" as const;
export const REVISOR_EFFORT = "low" as const;

/** Tokens acrescentados a cada pedido pelo esquema de saída e pela estrutura da mensagem. */
export const MARGEM_TOKENS_PEDIDO = 600;

/** Saídas típicas (para a estimativa mostrada no botão, não para a reserva). */
export const SAIDA_TIPICA_COPYWRITER = 2500;
export const SAIDA_TIPICA_REVISOR = 600;

/** Tokens estimados por excesso: 1 token por cada 3 caracteres (o texto em português dá mais). */
export function estimarTokens(texto: string): number {
  return Math.ceil([...texto].length / 3);
}

export function tokensDoPedido(instrucoes: Instrucoes): number {
  return estimarTokens(instrucoes.sistema) + estimarTokens(instrucoes.mensagem) + MARGEM_TOKENS_PEDIDO;
}

/** Conteúdo com todos os campos no tamanho máximo: o pior caso da entrada do Revisor. */
export function conteudoMaximo(): ConteudoCopy {
  const l = LIMITES_COPY;
  return {
    versaoEsquema: 1,
    headlines: Array.from({ length: l.headlines.max }, () => "x".repeat(l.headlines.caracteres)),
    anuncioCurto: "x".repeat(l.anuncioCurto),
    anuncioLongo: "x".repeat(l.anuncioLongo),
    mensagemWhatsapp: "x".repeat(l.mensagemWhatsapp),
    objecoes: Array.from({ length: l.objecoes.max }, () => ({
      objecao: "x".repeat(l.objecoes.objecao),
      resposta: "x".repeat(l.objecoes.resposta)
    }))
  };
}

/** Entrada do Revisor no pior caso, conhecida antes da primeira chamada. */
export function tokensRevisorPiorCaso(entrada: Omit<EntradaRevisor, "conteudo">): number {
  return tokensDoPedido(instrucoesRevisor({ ...entrada, conteudo: conteudoMaximo() }));
}

export type PlanoReserva = {
  copywriterUsd: number;
  revisorUsd: number;
  totalUsd: number;
  /** Estimativa típica da geração ao preço do modelo pedido. */
  estimadoUsd: number;
  cabe: boolean;
  motivo: string | null;
};

export const MOTIVO_RESERVA_EXCEDIDA =
  "Os dados desta oferta são demasiado longos para gerar textos dentro do limite de $0,50 por geração. Encurte a promessa, as provas ou as restrições.";

export function planearReserva(tokensEntradaCopywriter: number, tokensEntradaRevisor: number): PlanoReserva {
  const copywriterUsd = custoReservaUsd(tokensEntradaCopywriter, COPYWRITER_MAX_TOKENS);
  const revisorUsd = custoReservaUsd(tokensEntradaRevisor, REVISOR_MAX_TOKENS);
  const totalUsd = arredondarUsd(copywriterUsd + revisorUsd);
  const estimadoUsd = arredondarUsd(
    calcularCustoUsd({ modelo: MODELO_PADRAO, tokensEntrada: tokensEntradaCopywriter, tokensSaida: SAIDA_TIPICA_COPYWRITER }) +
      calcularCustoUsd({ modelo: MODELO_PADRAO, tokensEntrada: tokensEntradaRevisor, tokensSaida: SAIDA_TIPICA_REVISOR })
  );
  const cabe =
    totalUsd <= LIMITES_USD.porExecucao &&
    copywriterUsd <= LIMITES_USD.porExecucao &&
    revisorUsd <= LIMITES_USD.porExecucao;
  return { copywriterUsd, revisorUsd, totalUsd, estimadoUsd, cabe, motivo: cabe ? null : MOTIVO_RESERVA_EXCEDIDA };
}
