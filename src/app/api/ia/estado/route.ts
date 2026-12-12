import { NextResponse } from "next/server";
import { lerEstadoIA } from "@/lib/ia/estado";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

export async function GET() {
  const supabase = await clienteSupabaseServidor();
  if (!(await utilizadorAutenticado(supabase))) {
    return NextResponse.json({ ok: false, erro: { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo." } }, { status: 401 });
  }
  try {
    return NextResponse.json({ ok: true, estado: await lerEstadoIA(supabase, new Date()) });
  } catch (erro) {
    console.error("[ia] estado:", erro instanceof Error ? erro.message : erro);
    return NextResponse.json(
      { ok: false, erro: { codigo: "base_de_dados", mensagem: "Não foi possível ler o estado da IA. Tente de novo." } },
      { status: 500 }
    );
  }
}
