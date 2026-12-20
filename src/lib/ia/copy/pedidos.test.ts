import type Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { ESQUEMA_RESPOSTA_COPY, ESQUEMA_RESPOSTA_REVISOR } from "@/lib/ia/copy/esquemas";
import { BETA_FALLBACK, pedidoCopywriter, pedidoRevisor } from "@/lib/ia/copy/pedidos";

const instrucoes = { sistema: "s", mensagem: "m" };

describe("1B2.6 — parâmetros dos pedidos", () => {
  it("Copywriter: Opus 5.5, 5000 tokens, effort medium, formato JSON, fallbacks default", () => {
    expect(pedidoCopywriter(instrucoes)).toEqual({
      model: "claude-opus-5-5",
      max_tokens: 5000,
      betas: [BETA_FALLBACK],
      fallbacks: "default",
      system: "s",
      messages: [{ role: "user", content: "m" }],
      output_config: { effort: "medium", format: { type: "json_schema", schema: ESQUEMA_RESPOSTA_COPY } }
    });
  });

  it("Revisor: 2000 tokens, effort low, esquema próprio", () => {
    const p = pedidoRevisor(instrucoes);
    expect(p.max_tokens).toBe(2000);
    expect(p.output_config).toEqual({ effort: "low", format: { type: "json_schema", schema: ESQUEMA_RESPOSTA_REVISOR } });
    expect(p.fallbacks).toBe("default");
  });

  it("não desliga o pensamento nem usa budget_tokens (o Opus 5.5 recusa)", () => {
    expect("thinking" in pedidoCopywriter(instrucoes)).toBe(false);
  });

  it("o typecheck rejeita fallbacks no endpoint normal (só existe no beta)", () => {
    const normal: Anthropic.Messages.MessageCreateParamsNonStreaming = {
      model: "claude-opus-5-5",
      max_tokens: 1,
      messages: [],
      // @ts-expect-error `fallbacks` não existe em MessageCreateParams (SDK 1.20.0)
      fallbacks: "default"
    };
    expect(normal.max_tokens).toBe(1);
  });
});
