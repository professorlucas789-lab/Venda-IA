import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MODELO_PADRAO, custoDaResposta, custoReservaUsd, type UsoDaResposta } from "@/lib/ia/custos";
import { classificarErroIA, consumoDoErro, detalheTecnico, erroDoRegisto, erroIA, type CodigoErroIA, type ErroIA } from "@/lib/ia/erros";
import { execucaoPorId, numero } from "@/lib/ia/execucoes";
import { comUmaRepeticao, concluirExecucao, falharExecucao, iniciarExecucao, reservarExecucao, type ClienteRpc } from "@/lib/ia/financeiro";

export const TIPO_TESTE_LIGACAO = "teste_ligacao";

/** Teto de tokens de saída: garante que o teste custa menos de 1 cêntimo no Opus 5.5. */
export const MAX_TOKENS_TESTE = 300;
/** Estimativa por excesso dos tokens do pedido de teste. */
export const TOKENS_ENTRADA_ESTIMADOS = 64;
/**
 * Multiplicador de tentativas da reserva (contrato de integridade, 3.6): M = 1 no teste de ligação.
 * O preço conservador ($10 / $50) já cobre a tentativa principal no Opus 5.5 e uma de recurso
 * até $6 / $30 por milhão. Rever na etapa C com `usage.iterations` de respostas reais.
 */
export const MULTIPLICADOR_TENTATIVAS = 1;

export function reservaDoTeste(): number {
  return custoReservaUsd(TOKENS_ENTRADA_ESTIMADOS, MAX_TOKENS_TESTE) * MULTIPLICADOR_TENTATIVAS;
}

/** Forma mínima da resposta da IA usada aqui (o SDK devolve mais campos). */
export type RespostaIA = {
  model: string;
  usage: UsoDaResposta;
  content: ReadonlyArray<{ type: string; text?: string }>;
  stop_reason: string | null;
  _request_id?: string | null;
};

export type DependenciasTeste = {
  /** Chave da Anthropic configurada no servidor? */
  chaveConfigurada: boolean;
  /** Cliente com a chave secreta, só para as funções financeiras; null se não estiver configurado. */
  financeiro: ClienteRpc | null;
  /** Cliente com a sessão do utilizador (RLS), para ler o resultado de um pedido repetido. */
  leitor: SupabaseClient;
  /** Faz o pedido à IA. Só é chamado depois de a reserva ser aceite e iniciada. */
  chamarIA: () => Promise<RespostaIA>;
  /** Registo técnico (sem segredos). */
  registar?: (mensagem: string) => void;
};

export type ResultadoTeste =
  | {
      ok: true;
      modelo: string;
      custoUsd: number;
      tokensEntrada: number;
      tokensSaida: number;
      resposta: string;
      /** A mesma chave já tinha sido usada: devolve o resultado guardado, sem nova chamada. */
      repetido?: boolean;
      /** Aviso quando a gravação final falhou (o custo fica a contar como reserva). */
      aviso?: string;
    }
  | { ok: false; erro: ErroIA };

const AVISO_REGISTO =
  "A ligação funcionou, mas o registo final do custo falhou. Até ser confirmado, o custo conta como o valor reservado (nunca zero).";

function erroComMensagem(codigo: CodigoErroIA, mensagem?: string | null): { ok: false; erro: ErroIA } {
  const base = erroIA(codigo);
  return { ok: false, erro: mensagem ? { ...base, mensagem } : base };
}

/** Pedido repetido (mesma chave): devolve o que ficou registado, sem chamar a IA. */
async function resultadoRepetido(leitor: SupabaseClient, id: string): Promise<ResultadoTeste> {
  const linha = await execucaoPorId(leitor, id);
  if (!linha) return erroComMensagem("a_processar");
  switch (linha.estado) {
    case "concluida":
      return {
        ok: true,
        repetido: true,
        modelo: linha.modelo ?? MODELO_PADRAO,
        custoUsd: numero(linha.custo_estimado_usd),
        tokensEntrada: linha.tokens_entrada,
        tokensSaida: linha.tokens_saida,
        resposta: "Ligação OK (resultado já registado)."
      };
    case "bloqueada_por_limite":
      return erroComMensagem("limite_do_vendaflow", linha.erro);
    case "pendente":
    case "em_curso":
      return erroComMensagem("a_processar");
    case "por_reconciliar":
      return erroComMensagem("por_confirmar");
    case "falhou":
      return { ok: false, erro: erroDoRegisto(linha.erro) };
  }
}

/**
 * Teste de ligação pedido pelo utilizador (MVP-0, critério 6; contrato de integridade, etapa B).
 * Ordem: chave → reservar (base: limites + registo, numa transação) → iniciar → IA → concluir/falhar.
 * Nunca escreve diretamente em `execucoes`: tudo passa pelas funções financeiras da base.
 * Erros de comunicação com a base ANTES da chamada à IA são lançados (a rota responde
 * "nada foi gasto", o que é verdade: a IA só é chamada depois de `iniciar`).
 */
export async function executarTesteLigacao(
  pedido: { userId: string; chaveIdempotencia: string },
  deps: DependenciasTeste
): Promise<ResultadoTeste> {
  const registar = deps.registar ?? ((m: string) => console.error(m));
  if (!deps.chaveConfigurada) return erroComMensagem("sem_chave");
  if (!deps.financeiro) return erroComMensagem("registo_indisponivel");
  const financeiro = deps.financeiro;
  const userId = pedido.userId;

  const reserva = await reservarExecucao(financeiro, {
    userId,
    agente: "sistema",
    tipo: TIPO_TESTE_LIGACAO,
    modelo: MODELO_PADRAO,
    custoReservadoUsd: reservaDoTeste(),
    chaveIdempotencia: pedido.chaveIdempotencia
  });
  if (reserva.repetido) return resultadoRepetido(deps.leitor, reserva.id);
  if (!reserva.permitido) return erroComMensagem("limite_do_vendaflow", reserva.mensagem);

  const id = reserva.id;
  const inicio = await iniciarExecucao(financeiro, { id, userId });
  if (!inicio.ok) {
    return erroComMensagem(inicio.motivo === "reserva_expirada" ? "reserva_expirada" : "a_processar");
  }

  const avisarFalha = (operacao: string) => (erro: unknown, tentativa: number) =>
    registar(`[ia] ${operacao} da execução ${id} falhou (tentativa ${tentativa}/2): ${erro instanceof Error ? erro.message : String(erro)}`);

  /** Grava a falha; se a gravação falhar duas vezes, a execução fica `em_curso` e passa a `por_reconciliar` mais tarde. */
  const gravarFalha = async (erro: string, consumiu: "nao" | "desconhecido", pedidoAnthropicId: string | null) => {
    try {
      await comUmaRepeticao(
        () => falharExecucao(financeiro, { id, userId, erro: erro.slice(0, 2000), consumiu, pedidoAnthropicId }),
        avisarFalha("falhar_execucao")
      );
    } catch (erroValidacao) {
      registar(`[ia] falhar_execucao da execução ${id} recusado: ${erroValidacao instanceof Error ? erroValidacao.message : String(erroValidacao)}`);
    }
  };

  let resposta: RespostaIA;
  try {
    resposta = await deps.chamarIA();
  } catch (erro) {
    const classificado = classificarErroIA(erro);
    const pedidoId = erro && typeof erro === "object" && typeof (erro as { requestID?: unknown }).requestID === "string"
      ? ((erro as { requestID: string }).requestID)
      : null;
    await gravarFalha(`${classificado.codigo}: ${detalheTecnico(erro)}`, consumoDoErro(erro), pedidoId);
    return { ok: false, erro: classificado };
  }

  const pedidoAnthropicId = typeof resposta._request_id === "string" && resposta._request_id ? resposta._request_id.slice(0, 200) : null;
  let custo: ReturnType<typeof custoDaResposta>;
  try {
    custo = custoDaResposta(resposta.usage, MODELO_PADRAO, resposta.model);
  } catch (erro) {
    // A IA respondeu mas os tokens vieram num formato inválido: consumo desconhecido (custo assumido).
    await gravarFalha(`desconhecido: tokens inválidos na resposta (${detalheTecnico(erro)})`, "desconhecido", pedidoAnthropicId);
    return { ok: false, erro: erroIA("desconhecido") };
  }

  const texto = resposta.content
    .flatMap((bloco) => (bloco.type === "text" && typeof bloco.text === "string" ? [bloco.text] : []))
    .join(" ")
    .trim();
  const sucesso: ResultadoTeste = {
    ok: true,
    modelo: resposta.model,
    custoUsd: custo.custoUsd,
    tokensEntrada: custo.tokensEntrada,
    tokensSaida: custo.tokensSaida,
    resposta: texto.slice(0, 200) || "Ligação OK"
  };

  try {
    const fim = await comUmaRepeticao(
      () =>
        concluirExecucao(financeiro, {
          id,
          userId,
          modelo: resposta.model.slice(0, 80) || MODELO_PADRAO,
          tokensEntrada: custo.tokensEntrada,
          tokensSaida: custo.tokensSaida,
          custoUsd: custo.custoUsd,
          pedidoAnthropicId
        }),
      avisarFalha("concluir_execucao")
    );
    // `ja_concluida` na repetição quer dizer que a primeira tentativa gravou (resposta perdida).
    if (fim && (fim.ok || fim.motivo === "ja_concluida")) {
      if (fim.excedeuReserva) registar(`[ia] execução ${id}: custo estimado acima da reserva (excedeu_reserva).`);
      return sucesso;
    }
    if (fim) registar(`[ia] concluir_execucao da execução ${id} recusado: ${fim.motivo ?? "sem motivo"} (estado ${fim.estado ?? "?"}).`);
    return { ...sucesso, aviso: AVISO_REGISTO };
  } catch (erroValidacao) {
    // Custo incoerente com os tokens (não devia acontecer): regista como consumo desconhecido.
    registar(`[ia] concluir_execucao da execução ${id} recusado na validação: ${erroValidacao instanceof Error ? erroValidacao.message : String(erroValidacao)}`);
    await gravarFalha(`desconhecido: custo calculado incoerente com os tokens (${custo.custoUsd} USD)`, "desconhecido", pedidoAnthropicId);
    return { ...sucesso, aviso: AVISO_REGISTO };
  }
}
