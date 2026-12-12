import { NextResponse } from "next/server";
import { executarTesteLigacao } from "@/lib/ia/teste-ligacao";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

// Uma chamada à IA pode demorar; 60 s cobre o tempo limite do cliente (45 s) com margem.
export const maxDuration = 60;

const ESTADO_HTTP: Record<string, number> = {
  sem_chave: 503,
  limite_do_vendaflow: 429,
  demasiados_pedidos: 429,
  chave_invalida: 502,
  sem_credito: 502,
  limite_da_conta: 502,
  sem_permissao: 502,
  sobrecarregado: 503,
  servico_indisponivel: 503,
  sem_rede: 504,
  tempo_esgotado: 504
};

export async function POST() {
  const supabase = await clienteSupabaseServidor();
  if (!(await utilizadorAutenticado(supabase))) {
    return NextResponse.json({ ok: false, erro: { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo." } }, { status: 401 });
  }

  try {
    const resultado = await executarTesteLigacao(supabase);
    if (resultado.ok) return NextResponse.json(resultado);
    return NextResponse.json(resultado, { status: ESTADO_HTTP[resultado.erro.codigo] ?? 500 });
  } catch (erro) {
    console.error("[ia] teste de ligação falhou antes da chamada:", erro instanceof Error ? erro.message : erro);
    return NextResponse.json(
      {
        ok: false,
        erro: {
          codigo: "base_de_dados",
          mensagem: "Não foi possível registar o teste na base de dados. Nada foi gasto.",
          acao: "Verifique a ligação à internet e tente de novo.",
          tentarDeNovo: true
        }
      },
      { status: 500 }
    );
  }
}
