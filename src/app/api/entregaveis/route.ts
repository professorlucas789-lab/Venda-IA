import { NextResponse } from "next/server";
import { listarVersoes } from "@/lib/ia/copy/leitura";
import { erroInterno, pedidoInvalido, semSessao } from "@/lib/ia/copy/respostas-http";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

/** Versões de textos de uma oferta, com os custos das execuções ligadas (leitura com RLS). */
export async function GET(pedido: Request) {
  const supabase = await clienteSupabaseServidor();
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) return semSessao();

  const ofertaId = new URL(pedido.url).searchParams.get("ofertaId")?.trim();
  if (!ofertaId || ofertaId.length > 100) return pedidoInvalido("Falta a oferta.");

  try {
    return NextResponse.json({ ok: true, versoes: await listarVersoes(supabase, ofertaId) });
  } catch (erro) {
    console.error("[ia] leitura das versões falhou:", erro instanceof Error ? erro.message : erro);
    return erroInterno();
  }
}
