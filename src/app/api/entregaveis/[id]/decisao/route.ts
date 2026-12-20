import { NextResponse } from "next/server";
import { executarDecisao } from "@/lib/ia/copy/decisao";
import { gerarCopy } from "@/lib/ia/copy/geracao";
import { idValido, lerDecisao } from "@/lib/ia/copy/pedido-http";
import { configuracaoInvalida, erroInterno, pedidoInvalido, respostaErro, semSessao } from "@/lib/ia/copy/respostas-http";
import { dependenciasGeracao } from "@/lib/ia/copy/servidor";
import { versaoPorId } from "@/lib/ia/copy/leitura";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

// "Corrigir" gera a nova versão no mesmo pedido.
export const maxDuration = 120;

/** Aprovar, corrigir ou rejeitar uma versão. */
export async function POST(pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await clienteSupabaseServidor();
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) return semSessao();

  const { id } = await params;
  if (!idValido(id)) return pedidoInvalido("Versão desconhecida.");
  const lido = lerDecisao(await pedido.json().catch(() => null));
  if (!lido.ok) return pedidoInvalido(lido.mensagem);

  const config = lido.valor.decisao === "corrigir" ? dependenciasGeracao(supabase) : null;
  if (config && !config.ok) return configuracaoInvalida(config.motivo);

  try {
    const r = await executarDecisao(
      { userId, entregavelId: id.toLowerCase(), decisao: lido.valor },
      {
        sessao: supabase,
        versaoPorId: (v) => versaoPorId(supabase, v),
        gerar: (p) => (config?.ok ? gerarCopy(p, config.deps) : Promise.reject(new Error("geração não configurada")))
      }
    );
    if (r.ok) return NextResponse.json(r);
    return respostaErro(r.status, r.erro);
  } catch (erro) {
    console.error("[ia] decisão falhou:", erro instanceof Error ? erro.message : erro);
    return erroInterno();
  }
}
