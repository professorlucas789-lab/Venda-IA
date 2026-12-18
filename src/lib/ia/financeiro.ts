// Operações financeiras das execuções de IA (contrato de integridade, secções 3.3 e 6).
//
// Cada função chama UMA função da base por RPC (`reservar_execucao`, `iniciar_execucao`,
// `concluir_execucao`, `falhar_execucao`). As funções da base fazem tudo numa transação,
// com bloqueio global de limites; este módulo só valida as entradas (como a base) e
// interpreta as respostas, sem nunca escrever diretamente em `execucoes`.
//
// O cliente é injetado (em produção: `clienteSupabaseAdmin()`, com a chave secreta), para
// poder ser testado com um cliente simulado. Este ficheiro não lê variáveis de ambiente.

import { tetoCustoUsd } from "@/lib/ia/custos";
import { validarUsd, type EstadoExecucao, ESTADOS_EXECUCAO } from "@/lib/ia/limites";

/** Forma mínima do cliente Supabase usada aqui (permite testes com um cliente simulado). */
export type ClienteRpc = {
  rpc(
    funcao: string,
    argumentos: Record<string, unknown>
  ): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
};

/** Erro de comunicação com a base ou resposta inesperada. Nada sobre a IA. */
export class ErroFinanceiro extends Error {
  constructor(
    public readonly operacao: string,
    mensagem: string,
    public readonly codigo?: string
  ) {
    super(`${operacao}: ${mensagem}`);
    this.name = "ErroFinanceiro";
  }
}

export type Consumo = "sim" | "nao" | "desconhecido";

export type Reserva = {
  id: string;
  estado: EstadoExecucao;
  permitido: boolean;
  motivo: "execucao" | "dia" | "mes" | null;
  mensagem: string | null;
  gastoDiaUsd: number | null;
  gastoMesUsd: number | null;
  /** A mesma chave de idempotência já tinha sido usada: nada foi criado. */
  repetido: boolean;
};

export type ResultadoOperacao = {
  ok: boolean;
  estado: EstadoExecucao | null;
  motivo: string | null;
  excedeuReserva: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function texto(valor: unknown, nome: string, min: number, max: number): string {
  if (typeof valor !== "string" || valor.length < min || valor.length > max) {
    throw new RangeError(`${nome} tem de ter entre ${min} e ${max} caracteres.`);
  }
  return valor;
}

function uuid(valor: unknown, nome: string): string {
  if (typeof valor !== "string" || !UUID.test(valor)) throw new RangeError(`${nome} tem de ser um UUID.`);
  return valor;
}

/** Tokens: inteiros ≥ 0 (igual a `privado.validar_tokens`). */
export function validarTokensBase(valor: unknown, nome: string): number {
  if (typeof valor !== "number" || !Number.isInteger(valor) || valor < 0 || valor > 2_147_483_647) {
    throw new RangeError(`${nome} tem de ser um número inteiro igual ou maior que zero.`);
  }
  return valor;
}

/** Valida tokens e custo como a base: custo válido e não acima do teto dos tokens (3.4). */
export function validarConsumo(tokensEntrada: unknown, tokensSaida: unknown, custoUsd: unknown) {
  const entrada = validarTokensBase(tokensEntrada, "tokens de entrada");
  const saida = validarTokensBase(tokensSaida, "tokens de saída");
  const custo = validarUsd(custoUsd, "O custo estimado");
  if (custo > tetoCustoUsd(entrada, saida)) {
    throw new RangeError("O custo estimado é maior do que os tokens permitem.");
  }
  return { entrada, saida, custo };
}

function objeto(data: unknown, operacao: string): Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new ErroFinanceiro(operacao, "resposta inesperada da base");
  }
  return data as Record<string, unknown>;
}

function estadoOuNulo(valor: unknown): EstadoExecucao | null {
  return typeof valor === "string" && (ESTADOS_EXECUCAO as readonly string[]).includes(valor) ? (valor as EstadoExecucao) : null;
}

function numeroOuNulo(valor: unknown): number | null {
  const n = typeof valor === "string" ? Number.parseFloat(valor) : valor;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

async function chamar(cliente: ClienteRpc, funcao: string, argumentos: Record<string, unknown>): Promise<Record<string, unknown>> {
  let resposta: Awaited<ReturnType<ClienteRpc["rpc"]>>;
  try {
    resposta = await cliente.rpc(funcao, argumentos);
  } catch (erro) {
    throw new ErroFinanceiro(funcao, erro instanceof Error ? erro.message : String(erro));
  }
  if (resposta.error) throw new ErroFinanceiro(funcao, resposta.error.message, resposta.error.code);
  return objeto(resposta.data, funcao);
}

/** Cria a execução e reserva o custo, numa só transação na base (3.3). */
export async function reservarExecucao(
  cliente: ClienteRpc,
  p: { userId: string; agente: string; tipo: string; modelo: string; custoReservadoUsd: number; chaveIdempotencia: string }
): Promise<Reserva> {
  const r = await chamar(cliente, "reservar_execucao", {
    p_user_id: uuid(p.userId, "user_id"),
    p_agente: texto(p.agente, "agente", 1, 60),
    p_tipo: texto(p.tipo, "tipo", 1, 60),
    p_modelo: texto(p.modelo, "modelo", 1, 80),
    p_custo_reservado: validarUsd(p.custoReservadoUsd, "O custo reservado"),
    p_chave_idempotencia: uuid(p.chaveIdempotencia, "chave de idempotência")
  });
  const id = r.id;
  const estado = estadoOuNulo(r.estado);
  if (typeof id !== "string" || !UUID.test(id) || !estado || typeof r.permitido !== "boolean") {
    throw new ErroFinanceiro("reservar_execucao", "resposta incompleta da base");
  }
  const motivo = r.motivo === "execucao" || r.motivo === "dia" || r.motivo === "mes" ? r.motivo : null;
  return {
    id,
    estado,
    permitido: r.permitido,
    motivo,
    mensagem: typeof r.mensagem === "string" ? r.mensagem : null,
    gastoDiaUsd: numeroOuNulo(r.gasto_dia),
    gastoMesUsd: numeroOuNulo(r.gasto_mes),
    repetido: r.repetido === true
  };
}

function resultado(r: Record<string, unknown>, operacao: string): ResultadoOperacao {
  if (typeof r.ok !== "boolean") throw new ErroFinanceiro(operacao, "resposta incompleta da base");
  return {
    ok: r.ok,
    estado: estadoOuNulo(r.estado),
    motivo: typeof r.motivo === "string" ? r.motivo : null,
    excedeuReserva: r.excedeu_reserva === true
  };
}

/** `pendente → em_curso`. Recusa (ok=false) se a reserva expirou ou o estado não é `pendente`. */
export async function iniciarExecucao(cliente: ClienteRpc, p: { id: string; userId: string }): Promise<ResultadoOperacao> {
  const r = await chamar(cliente, "iniciar_execucao", { p_id: uuid(p.id, "id"), p_user_id: uuid(p.userId, "user_id") });
  return resultado(r, "iniciar_execucao");
}

/** `em_curso → concluida`, com tokens e custo (`origem_custo = tokens_reportados`). Só uma vez. */
export async function concluirExecucao(
  cliente: ClienteRpc,
  p: { id: string; userId: string; modelo: string; tokensEntrada: number; tokensSaida: number; custoUsd: number; pedidoAnthropicId: string | null }
): Promise<ResultadoOperacao> {
  const { entrada, saida, custo } = validarConsumo(p.tokensEntrada, p.tokensSaida, p.custoUsd);
  const r = await chamar(cliente, "concluir_execucao", {
    p_id: uuid(p.id, "id"),
    p_user_id: uuid(p.userId, "user_id"),
    p_modelo: texto(p.modelo, "modelo", 1, 80),
    p_tokens_entrada: entrada,
    p_tokens_saida: saida,
    p_custo_estimado: custo,
    p_pedido_anthropic_id: p.pedidoAnthropicId ? texto(p.pedidoAnthropicId, "pedido_anthropic_id", 1, 200) : null
  });
  return resultado(r, "concluir_execucao");
}

/**
 * Regista a falha. `consumiu`:
 * - `nao`: erro antes de qualquer consumo → `falhou`, custo 0;
 * - `sim`: consumo conhecido (tokens e custo obrigatórios) → `falhou` com esse custo;
 * - `desconhecido`: tempo esgotado ou rede cortada a meio → `por_reconciliar`, custo assumido = reserva.
 */
export async function falharExecucao(
  cliente: ClienteRpc,
  p: {
    id: string;
    userId: string;
    erro: string;
    consumiu: Consumo;
    tokensEntrada?: number;
    tokensSaida?: number;
    custoUsd?: number;
    pedidoAnthropicId?: string | null;
  }
): Promise<ResultadoOperacao> {
  if (p.consumiu !== "sim" && p.consumiu !== "nao" && p.consumiu !== "desconhecido") {
    throw new RangeError("consumiu tem de ser sim, nao ou desconhecido.");
  }
  const argumentos: Record<string, unknown> = {
    p_id: uuid(p.id, "id"),
    p_user_id: uuid(p.userId, "user_id"),
    p_erro: texto(p.erro.slice(0, 2000) || "erro sem descrição", "erro", 1, 2000),
    p_consumiu: p.consumiu,
    p_pedido_anthropic_id: p.pedidoAnthropicId ? texto(p.pedidoAnthropicId, "pedido_anthropic_id", 1, 200) : null
  };
  if (p.consumiu === "sim") {
    const { entrada, saida, custo } = validarConsumo(p.tokensEntrada, p.tokensSaida, p.custoUsd);
    argumentos.p_tokens_entrada = entrada;
    argumentos.p_tokens_saida = saida;
    argumentos.p_custo_estimado = custo;
  }
  const r = await chamar(cliente, "falhar_execucao", argumentos);
  return resultado(r, "falhar_execucao");
}

/**
 * Repete UMA vez uma gravação final que falhou por erro de comunicação (3.8).
 * Se a segunda tentativa também falhar, devolve null: a execução fica `em_curso` e a
 * reserva seguinte passa-a a `por_reconciliar` com o custo assumido (nunca $0).
 * Erros de validação (RangeError) não são repetidos: são lançados.
 */
export async function comUmaRepeticao<T>(operacao: () => Promise<T>, aoFalhar: (erro: unknown, tentativa: number) => void): Promise<T | null> {
  for (let tentativa = 1; tentativa <= 2; tentativa += 1) {
    try {
      return await operacao();
    } catch (erro) {
      if (erro instanceof RangeError) throw erro;
      aoFalhar(erro, tentativa);
    }
  }
  return null;
}
