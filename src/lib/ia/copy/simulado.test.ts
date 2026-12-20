import { describe, expect, it } from "vitest";
import { entradaCopywriter } from "@/lib/ia/copy/dados-teste";
import { pedidoCopywriter, pedidoRevisor } from "@/lib/ia/copy/pedidos";
import { instrucoesCopywriter, instrucoesRevisor } from "@/lib/ia/copy/instrucoes";
import { interpretarRespostaCopy, interpretarRespostaRevisor } from "@/lib/ia/copy/validacao";
import { MODELO_SIMULADO, MOTIVO_SIMULADO_EM_PRODUCAO, modoIA, respostaSimulada } from "@/lib/ia/copy/simulado";

describe("modoIA (1B3.6)", () => {
  it("sem IA_MODO, vazio ou 'real' → real", () => {
    expect(modoIA({})).toEqual({ ok: true, modo: "real" });
    expect(modoIA({ IA_MODO: "  " })).toEqual({ ok: true, modo: "real" });
    expect(modoIA({ IA_MODO: "Real", VERCEL_ENV: "production" })).toEqual({ ok: true, modo: "real" });
  });

  it("simulado fora de produção → simulado", () => {
    expect(modoIA({ IA_MODO: "simulado" })).toEqual({ ok: true, modo: "simulado" });
    expect(modoIA({ IA_MODO: " SIMULADO ", VERCEL_ENV: "preview" })).toEqual({ ok: true, modo: "simulado" });
  });

  it("simulado em produção → recusado (nunca cai para a IA real)", () => {
    expect(modoIA({ IA_MODO: "simulado", VERCEL_ENV: "production" })).toEqual({ ok: false, motivo: MOTIVO_SIMULADO_EM_PRODUCAO });
  });

  it("valor desconhecido → recusado", () => {
    expect(modoIA({ IA_MODO: "falso" })).toMatchObject({ ok: false });
  });
});

const texto = (r: ReturnType<typeof respostaSimulada>) => ({ stopReason: r.stop_reason, texto: r.content[0].text });

describe("respostaSimulada", () => {
  const entrada = entradaCopywriter();

  it("Copywriter: resposta válida segundo o esquema, custo zero", () => {
    const r = respostaSimulada(pedidoCopywriter(instrucoesCopywriter(entrada)));
    expect(r.model).toBe(MODELO_SIMULADO);
    expect(r.usage).toEqual({ input_tokens: 0, output_tokens: 0 });
    expect(interpretarRespostaCopy(texto(r))).toMatchObject({ ok: true });
  });

  it("Revisor: resposta válida e aprovada", () => {
    const copy = respostaSimulada(pedidoCopywriter(instrucoesCopywriter(entrada)));
    const conteudo = JSON.parse(copy.content[0].text);
    const r = respostaSimulada(pedidoRevisor(instrucoesRevisor({ ...entrada, conteudo })));
    expect(interpretarRespostaRevisor(texto(r))).toMatchObject({ ok: true, valor: { resultado: "aprovado" } });
  });
});
