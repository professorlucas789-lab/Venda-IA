// Corpo dos pedidos à API (puro, sem rede). Tipado com os tipos do SDK 1.20.0 para que o
// typecheck confirme os parâmetros usados (plano 1B2.6).
//
// `fallbacks` só existe no endpoint beta (`client.beta.messages`) com o cabeçalho
// `server-side-fallback-2026-07-01` (CONFIRMADO nos tipos do SDK 1.20.0). `output_config.format`
// e `effort` existem nos dois endpoints. O pensamento fica no modo adaptativo por omissão
// (o Opus 5.5 recusa desligá-lo); a profundidade controla-se com `effort`.

import type Anthropic from "@anthropic-ai/sdk";
import { MODELO_PADRAO } from "@/lib/ia/custos";
import { ESQUEMA_RESPOSTA_COPY, ESQUEMA_RESPOSTA_REVISOR } from "@/lib/ia/copy/esquemas";
import type { Instrucoes } from "@/lib/ia/copy/instrucoes";
import { COPYWRITER_EFFORT, COPYWRITER_MAX_TOKENS, REVISOR_EFFORT, REVISOR_MAX_TOKENS } from "@/lib/ia/copy/reserva";

export const BETA_FALLBACK = "server-side-fallback-2026-07-01" as const;

export type PedidoIA = Anthropic.Beta.Messages.MessageCreateParamsNonStreaming;

function pedido(
  instrucoes: Instrucoes,
  maxTokens: number,
  effort: "low" | "medium",
  schema: Record<string, unknown>
): PedidoIA {
  return {
    model: MODELO_PADRAO,
    max_tokens: maxTokens,
    betas: [BETA_FALLBACK],
    fallbacks: "default",
    system: instrucoes.sistema,
    messages: [{ role: "user", content: instrucoes.mensagem }],
    output_config: { effort, format: { type: "json_schema", schema } }
  };
}

export function pedidoCopywriter(instrucoes: Instrucoes): PedidoIA {
  return pedido(instrucoes, COPYWRITER_MAX_TOKENS, COPYWRITER_EFFORT, ESQUEMA_RESPOSTA_COPY);
}

export function pedidoRevisor(instrucoes: Instrucoes): PedidoIA {
  return pedido(instrucoes, REVISOR_MAX_TOKENS, REVISOR_EFFORT, ESQUEMA_RESPOSTA_REVISOR);
}
