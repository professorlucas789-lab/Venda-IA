import { NextResponse } from "next/server";
import { chaveIAConfigurada, clienteIA } from "@/lib/ia/cliente";
import { MODELO_PADRAO } from "@/lib/ia/custos";
import { lerChaveIdempotencia } from "@/lib/ia/idempotencia";
import { MAX_TOKENS_TESTE, executarTesteLigacao, type RespostaIA } from "@/lib/ia/teste-ligacao";
import { adminConfigurado, clienteSupabaseAdmin } from "@/lib/supabase/admin";
import { clienteSupabaseServidor, utilizadorAutenticado } from "@/lib/supabase/servidor";

// Uma chamada à IA pode demorar; 60 s cobre o tempo limite do cliente (45 s) com margem.
export const maxDuration = 60;

const ESTADO_HTTP: Record<string, number> = {
  sem_chave: 503,
  registo_indisponivel: 503,
  limite_do_vendaflow: 429,
  demasiados_pedidos: 429,
  a_processar: 409,
  reserva_expirada: 409,
  por_confirmar: 409,
  chave_invalida: 502,
  sem_credito: 502,
  limite_da_conta: 502,
  sem_permissao: 502,
  sobrecarregado: 503,
  servico_indisponivel: 503,
  sem_rede: 504,
  tempo_esgotado: 504
};

/** Pedido mínimo à IA (só é feito depois de a base aceitar e iniciar a reserva). */
async function chamarIA(): Promise<RespostaIA> {
  const resposta = await clienteIA().beta.messages.create({
    model: MODELO_PADRAO,
    max_tokens: MAX_TOKENS_TESTE,
    output_config: { effort: "low" },
    // Recurso no servidor: se o modelo recusar, a Anthropic tenta um modelo alternativo.
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    messages: [{ role: "user", content: "Teste de ligação. Responde apenas: Ligação OK." }]
  });
  return resposta as unknown as RespostaIA;
}

export async function POST(pedido: Request) {
  const supabase = await clienteSupabaseServidor();
  // O user_id vem SÓ da sessão verificada (getClaims); nunca do corpo do pedido (6.6).
  const userId = await utilizadorAutenticado(supabase);
  if (!userId) {
    return NextResponse.json({ ok: false, erro: { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo." } }, { status: 401 });
  }

  const corpo: unknown = await pedido.json().catch(() => null);
  const chaveIdempotencia = lerChaveIdempotencia(corpo);
  if (!chaveIdempotencia) {
    return NextResponse.json(
      {
        ok: false,
        erro: {
          codigo: "pedido_invalido",
          mensagem: "Pedido inválido: falta a identificação do clique. Nada foi gasto.",
          acao: "Recarregue a página e tente de novo.",
          tentarDeNovo: true
        }
      },
      { status: 400 }
    );
  }

  try {
    const resultado = await executarTesteLigacao(
      { userId, chaveIdempotencia },
      {
        chaveConfigurada: chaveIAConfigurada(),
        financeiro: adminConfigurado() ? clienteSupabaseAdmin() : null,
        leitor: supabase,
        chamarIA
      }
    );
    if (resultado.ok) return NextResponse.json(resultado);
    return NextResponse.json(resultado, { status: ESTADO_HTTP[resultado.erro.codigo] ?? 500 });
  } catch (erro) {
    // Só chega aqui por erro da base ANTES da chamada à IA (reservar/iniciar): nada foi gasto.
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
