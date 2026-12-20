import "server-only";
// Montagem das dependências reais da geração (rotas do servidor). Lê variáveis de ambiente.

import type { SupabaseClient } from "@supabase/supabase-js";
import { chaveIAConfigurada, clienteIA } from "@/lib/ia/cliente";
import type { DependenciasGeracao, RespostaIA } from "@/lib/ia/copy/geracao";
import { carregarDados, versaoEmCurso, versaoPorId, versaoViva } from "@/lib/ia/copy/leitura";
import type { PedidoIA } from "@/lib/ia/copy/pedidos";
import { modoIA, respostaSimulada } from "@/lib/ia/copy/simulado";
import { adminConfigurado, clienteSupabaseAdmin } from "@/lib/supabase/admin";

/**
 * Tempos limite: a função tem 120 s (`maxDuration`). Copywriter 75 s + Revisor 35 s, sem
 * repetições automáticas do SDK (uma repetição podia passar os 120 s e deixar a função cortada).
 * Um erro temporário (429/529) aparece ao utilizador com "tente de novo".
 */
export const TEMPO_COPYWRITER_MS = 75_000;
export const TEMPO_REVISOR_MS = 35_000;

async function chamarIAReal(pedido: PedidoIA): Promise<RespostaIA> {
  const ehRevisor = "resultado" in ((pedido.output_config?.format?.schema as { properties?: object } | undefined)?.properties ?? {});
  const cliente = clienteIA({ timeout: ehRevisor ? TEMPO_REVISOR_MS : TEMPO_COPYWRITER_MS, maxRetries: 0 });
  const resposta = await cliente.beta.messages.create(pedido);
  return resposta as unknown as RespostaIA;
}

export type ConfiguracaoGeracao = { ok: true; deps: DependenciasGeracao } | { ok: false; motivo: string };

export function dependenciasGeracao(sessao: SupabaseClient): ConfiguracaoGeracao {
  const modo = modoIA(process.env);
  if (!modo.ok) return { ok: false, motivo: modo.motivo };
  return {
    ok: true,
    deps: {
      financeiro: adminConfigurado() ? clienteSupabaseAdmin() : null,
      modo: modo.modo,
      chaveConfigurada: modo.modo === "simulado" || chaveIAConfigurada(),
      carregar: (ofertaId) => carregarDados(sessao, ofertaId),
      versaoPorId: (id) => versaoPorId(sessao, id),
      versaoViva: (grupoId) => versaoViva(sessao, grupoId),
      versaoEmCurso: (ofertaId) => versaoEmCurso(sessao, ofertaId),
      chamarIA: modo.modo === "simulado" ? async (p) => respostaSimulada(p) : chamarIAReal,
      agora: () => new Date()
    }
  };
}

/** A geração pode correr neste ambiente? (mostrado antes do clique; não cria clientes nem gasta nada) */
export type DisponibilidadeIA = { disponivel: true; modo: "real" | "simulado" } | { disponivel: false; motivo: string; acao: string };

export function disponibilidadeIA(): DisponibilidadeIA {
  const modo = modoIA(process.env);
  if (!modo.ok) return { disponivel: false, motivo: modo.motivo, acao: "Corrija a configuração do servidor." };
  if (modo.modo === "real" && !chaveIAConfigurada()) {
    return { disponivel: false, motivo: "A chave da IA ainda não está configurada.", acao: "Veja o passo 1 na página Assistente de IA." };
  }
  if (!adminConfigurado()) {
    return {
      disponivel: false,
      motivo: "O registo de custos da IA não está configurado neste ambiente.",
      acao: "É preciso configurar a chave secreta do Supabase na Vercel."
    };
  }
  return { disponivel: true, modo: modo.modo };
}
