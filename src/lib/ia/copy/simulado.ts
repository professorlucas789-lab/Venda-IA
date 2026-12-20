// IA simulada (`IA_MODO=simulado`) para testes de browser sem chave nem custo (plano 1B3.6).
// Recusada em produção: com `VERCEL_ENV=production`, a geração não corre (nunca cai para
// a IA real sem aviso, nem a IA simulada chega aos textos reais de produção).

import type { PedidoIA } from "@/lib/ia/copy/pedidos";

export type ModoIA = { ok: true; modo: "real" | "simulado" } | { ok: false; motivo: string };

export const MOTIVO_SIMULADO_EM_PRODUCAO = "A IA simulada não pode ser usada em produção.";
export const MODELO_SIMULADO = "simulado";

export function modoIA(env: Readonly<Record<string, string | undefined>>): ModoIA {
  const pedido = env.IA_MODO?.trim().toLowerCase();
  if (!pedido || pedido === "real") return { ok: true, modo: "real" };
  if (pedido !== "simulado") return { ok: false, motivo: `IA_MODO desconhecido: ${pedido}.` };
  if (env.VERCEL_ENV === "production") return { ok: false, motivo: MOTIVO_SIMULADO_EM_PRODUCAO };
  return { ok: true, modo: "simulado" };
}

type Dados = { oferta?: { promessa?: unknown }; produto?: { nome?: unknown } };

function lerDados(pedido: PedidoIA): Dados {
  const mensagem = pedido.messages[0]?.content;
  const texto = typeof mensagem === "string" ? mensagem : "";
  const m = /<dados>\n([\s\S]*)\n<\/dados>$/.exec(texto);
  try {
    return m ? (JSON.parse(m[1]) as Dados) : {};
  } catch {
    return {};
  }
}

/**
 * Resposta determinística, sem preços. O anúncio curto repete a promessa da oferta, para que um
 * teste possa provocar a reprovação pelas regras (por exemplo, uma promessa com "cura").
 * Tokens a zero: o custo registado é $0.
 */
export function respostaSimulada(pedido: PedidoIA) {
  const props = (pedido.output_config?.format?.schema as { properties?: Record<string, unknown> } | undefined)?.properties ?? {};
  const ehRevisor = "resultado" in props;
  const d = lerDados(pedido);
  const nome = typeof d.produto?.nome === "string" ? d.produto.nome : "o produto";
  const promessa = typeof d.oferta?.promessa === "string" ? d.oferta.promessa : "Resultado prometido";
  const corpo = ehRevisor
    ? { resultado: "aprovado", motivos: [] }
    : {
        headlines: [`Conheça ${nome}`.slice(0, 120), "Peça já pelo WhatsApp", "Pague só na entrega"],
        anuncioCurto: promessa.slice(0, 300),
        anuncioLongo: `${promessa}. Fale connosco pelo WhatsApp e tire as suas dúvidas.`.slice(0, 2200),
        mensagemWhatsapp: `Olá, quero saber mais sobre ${nome}.`.slice(0, 500),
        objecoes: [
          { objecao: "Funciona mesmo?", resposta: "Explicamos tudo antes da compra." },
          { objecao: "Quanto tempo demora a entrega?", resposta: "Confirmamos o prazo na conversa." },
          { objecao: "E se não gostar?", resposta: "Fale connosco e ajudamos." }
        ]
      };
  return {
    model: MODELO_SIMULADO,
    usage: { input_tokens: 0, output_tokens: 0 },
    content: [{ type: "text", text: JSON.stringify(corpo) }],
    stop_reason: "end_turn" as string | null,
    _request_id: null as string | null
  };
}
