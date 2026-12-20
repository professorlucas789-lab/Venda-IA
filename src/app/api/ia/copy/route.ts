import { NextResponse } from "next/server";
import { gerarCopy } from "@/lib/ia/copy/geracao";
import { lerPedidoGeracao } from "@/lib/ia/copy/pedido-http";
import { configuracaoInvalida, erroInterno, pedidoInvalido, respostaErro, semSessao } from "@/lib/ia/copy/respostas-http";
import { dependenciasGeracao } from "@/lib/ia/copy/servidor";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

// Copywriter (até 75 s) + Revisor (até 35 s) + base de dados (contrato 6.4: 120 s).
export const maxDuration = 120;

/** Gera textos para uma oferta (versão inicial, correção ou nova tentativa). */
export async function POST(pedido: Request) {
  const supabase = await clienteSupabaseServidor();
  // O user_id vem SÓ da sessão verificada (getClaims); nunca do corpo do pedido.
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) return semSessao();

  const lido = lerPedidoGeracao(await pedido.json().catch(() => null));
  if (!lido.ok) return pedidoInvalido(lido.mensagem);

  const config = dependenciasGeracao(supabase);
  if (!config.ok) return configuracaoInvalida(config.motivo);

  try {
    const r = await gerarCopy({ userId, ...lido.valor }, config.deps);
    if (r.ok) return NextResponse.json(r);
    return respostaErro(r.status, r.erro, { entregavelId: r.entregavelId });
  } catch (erro) {
    console.error("[ia] geração de textos falhou:", erro instanceof Error ? erro.message : erro);
    return erroInterno();
  }
}
