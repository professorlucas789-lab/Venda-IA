import { NextResponse } from "next/server";
import { previsaoGeracao } from "@/lib/ia/copy/geracao";
import { carregarDados, listarVersoes } from "@/lib/ia/copy/leitura";
import { erroInterno, pedidoInvalido, semSessao } from "@/lib/ia/copy/respostas-http";
import { disponibilidadeIA } from "@/lib/ia/copy/servidor";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

/**
 * Versões de textos de uma oferta, com os custos das execuções ligadas (leitura com RLS),
 * e a pré-visualização da próxima geração (custo estimado, máximo autorizado, avisos).
 * Só leituras: nada é gasto.
 */
export async function GET(pedido: Request) {
  const supabase = await clienteSupabaseServidor();
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) return semSessao();

  const ofertaId = new URL(pedido.url).searchParams.get("ofertaId")?.trim();
  if (!ofertaId || ofertaId.length > 100) return pedidoInvalido("Falta a oferta.");

  try {
    const [versoes, dados] = await Promise.all([listarVersoes(supabase, ofertaId), carregarDados(supabase, ofertaId)]);
    return NextResponse.json({
      ok: true,
      versoes,
      previsao: dados ? previsaoGeracao(dados) : null,
      ia: disponibilidadeIA()
    });
  } catch (erro) {
    console.error("[ia] leitura das versões falhou:", erro instanceof Error ? erro.message : erro);
    return erroInterno();
  }
}
