import { NextResponse } from "next/server";
import { ErroEscrita, marcarFalha } from "@/lib/ia/copy/escrita";
import { MOTIVO_INTERROMPIDO } from "@/lib/ia/copy/geracao";
import { idValido } from "@/lib/ia/copy/pedido-http";
import { erroInterno, pedidoInvalido, respostaErro, semSessao } from "@/lib/ia/copy/respostas-http";
import { adminConfigurado, clienteSupabaseAdmin } from "@/lib/supabase/admin";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

/**
 * Interromper uma geração: a versão passa a `falhou` ("interrompido pelo utilizador").
 * A geração em curso para no passo seguinte; o custo já gasto fica registado nas execuções.
 */
export async function POST(_pedido: Request, { params }: { params: Promise<{ id: string }> }) {
  const supabase = await clienteSupabaseServidor();
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) return semSessao();

  const { id } = await params;
  if (!idValido(id)) return pedidoInvalido("Versão desconhecida.");
  if (!adminConfigurado()) {
    return respostaErro(503, { codigo: "registo_indisponivel", mensagem: "O registo da IA não está configurado.", acao: "Tente mais tarde.", tentarDeNovo: false });
  }

  try {
    await marcarFalha(clienteSupabaseAdmin(), { userId, entregavelId: id.toLowerCase(), motivo: MOTIVO_INTERROMPIDO });
    return NextResponse.json({ ok: true, estado: "falhou" });
  } catch (erro) {
    if (erro instanceof ErroEscrita && erro.codigo === "transicao_invalida") {
      return respostaErro(409, { codigo: "transicao_invalida", mensagem: "Esta geração já terminou.", acao: "Recarregue a página.", tentarDeNovo: false });
    }
    if (erro instanceof ErroEscrita && erro.codigo === "entregavel_nao_encontrado") {
      return respostaErro(404, { codigo: "entregavel_nao_encontrado", mensagem: "Esta versão já não existe.", acao: "Recarregue a página.", tentarDeNovo: false });
    }
    console.error("[ia] interromper falhou:", erro instanceof Error ? erro.message : erro);
    return erroInterno();
  }
}
