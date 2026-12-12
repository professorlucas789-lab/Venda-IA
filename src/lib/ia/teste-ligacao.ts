import "server-only";
import type { clienteSupabaseServidor } from "@/lib/supabase/servidor";
import { chaveIAConfigurada, clienteIA } from "@/lib/ia/cliente";
import { MODELO_PADRAO, custoDaResposta, custoReservaUsd } from "@/lib/ia/custos";
import { classificarErroIA, detalheTecnico, erroIA, type ErroIA } from "@/lib/ia/erros";
import { lerExecucoesDoMes, paraLimite } from "@/lib/ia/execucoes";
import { TIPO_TESTE_LIGACAO } from "@/lib/ia/estado";
import { avaliarLimites } from "@/lib/ia/limites";

type Supabase = Awaited<ReturnType<typeof clienteSupabaseServidor>>;

/** Teto de tokens de saída: garante que o teste custa menos de 1 cêntimo no Opus 5.5. */
const MAX_TOKENS_TESTE = 300;
/** Estimativa por excesso dos tokens do pedido de teste. */
const TOKENS_ENTRADA_ESTIMADOS = 64;

export type ResultadoTeste =
  | { ok: true; modelo: string; custoUsd: number; tokensEntrada: number; tokensSaida: number; resposta: string }
  | { ok: false; erro: ErroIA };

/**
 * Teste de ligação pedido pelo utilizador (MVP-0, critério 6).
 * Ordem: chave → reserva na base → limites → chamada → registo do resultado.
 * A reserva é gravada ANTES de verificar os limites: dois pedidos em simultâneo veem a
 * reserva um do outro, e o pior caso é bloquear (falha fechada), nunca gastar a mais.
 */
export async function executarTesteLigacao(supabase: Supabase, agora = new Date()): Promise<ResultadoTeste> {
  if (!chaveIAConfigurada()) return { ok: false, erro: erroIA("sem_chave") };

  const reserva = custoReservaUsd(TOKENS_ENTRADA_ESTIMADOS, MAX_TOKENS_TESTE);
  const { data: criada, error: erroCriar } = await supabase
    .from("execucoes")
    .insert({ agente: "sistema", tipo: TIPO_TESTE_LIGACAO, estado: "pendente", modelo: MODELO_PADRAO, custo_previsto_usd: reserva })
    .select("id")
    .single();
  if (erroCriar || !criada) {
    throw new Error(`Não foi possível registar a execução: ${erroCriar?.message ?? "sem resposta"}`);
  }
  const id = criada.id as string;

  const atualizar = async (campos: Record<string, unknown>) => {
    const { error } = await supabase
      .from("execucoes")
      .update({ ...campos, atualizado_em: new Date().toISOString() })
      .eq("id", id);
    if (error) console.error(`[ia] falha ao atualizar a execução ${id}: ${error.message}`);
  };

  // Limites: contam todas as execuções do mês, exceto esta (que entra como custo previsto).
  const outras = (await lerExecucoesDoMes(supabase, agora)).filter((linha) => linha.id !== id).map(paraLimite);
  const limites = avaliarLimites({ custoPrevistoUsd: reserva, execucoes: outras, agora });
  if (!limites.permitido) {
    await atualizar({ estado: "bloqueada_por_limite", erro: limites.mensagem, concluido_em: new Date().toISOString() });
    return { ok: false, erro: { ...erroIA("limite_do_vendaflow"), mensagem: limites.mensagem } };
  }

  await atualizar({ estado: "em_curso" });

  try {
    const resposta = await clienteIA().beta.messages.create({
      model: MODELO_PADRAO,
      max_tokens: MAX_TOKENS_TESTE,
      output_config: { effort: "low" },
      // Recurso no servidor: se o modelo recusar, a Anthropic tenta um modelo alternativo.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      messages: [{ role: "user", content: "Teste de ligação. Responde apenas: Ligação OK." }]
    });

    const custo = custoDaResposta(resposta.usage, MODELO_PADRAO, resposta.model);
    const texto = resposta.content
      .flatMap((bloco) => (bloco.type === "text" ? [bloco.text] : []))
      .join(" ")
      .trim();

    await atualizar({
      estado: "concluida",
      modelo: resposta.model,
      tokens_entrada: custo.tokensEntrada,
      tokens_saida: custo.tokensSaida,
      custo_estimado_usd: custo.custoUsd,
      erro: resposta.stop_reason === "refusal" ? "A IA recusou o pedido de teste (a ligação funciona)." : null,
      concluido_em: new Date().toISOString()
    });

    return {
      ok: true,
      modelo: resposta.model,
      custoUsd: custo.custoUsd,
      tokensEntrada: custo.tokensEntrada,
      tokensSaida: custo.tokensSaida,
      resposta: texto.slice(0, 200) || "Ligação OK"
    };
  } catch (erro) {
    const classificado = classificarErroIA(erro);
    await atualizar({
      estado: "falhou",
      erro: `${classificado.codigo}: ${detalheTecnico(erro)}`.slice(0, 2000),
      concluido_em: new Date().toISOString()
    });
    return { ok: false, erro: classificado };
  }
}
