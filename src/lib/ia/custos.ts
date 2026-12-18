// Custo estimado das chamadas à IA (PRD-V2, MVP-0, critério 5).
// Função pura: não faz pedidos à rede. Valores em USD.
//
// Preços por milhão de tokens (tabela oficial da Anthropic, 11/2026).
// Se a Anthropic responder com um modelo que não está na tabela (por exemplo, um
// modelo de recurso escolhido pelo servidor), usamos um preço CONSERVADOR (alto),
// para que o controlo de gastos nunca subestime o custo.

export const MODELO_PADRAO = "claude-opus-5-5";

export type PrecoModelo = {
  /** USD por milhão de tokens de entrada */
  entrada: number;
  /** USD por milhão de tokens de saída */
  saida: number;
};

export const PRECOS_POR_MODELO: Readonly<Record<string, PrecoModelo>> = {
  "claude-opus-5-5": { entrada: 4, saida: 20 },
  "claude-opus-5": { entrada: 5, saida: 25 },
  "claude-opus-4-8": { entrada: 5, saida: 25 },
  "claude-sonnet-5-5": { entrada: 2, saida: 10 },
  "claude-sonnet-5": { entrada: 2, saida: 10 },
  "claude-haiku-5-5": { entrada: 0.1, saida: 0.5 }
};

/** Preço usado para modelos desconhecidos: o mais alto da gama atual (nunca subestima). */
export const PRECO_CONSERVADOR: PrecoModelo = { entrada: 10, saida: 50 };

export function precoDoModelo(modelo: string): PrecoModelo {
  return PRECOS_POR_MODELO[modelo] ?? PRECO_CONSERVADOR;
}

export type UsoTokens = {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  /**
   * Tokens lidos ou escritos em cache. O MVP-0 não usa cache; se aparecerem,
   * são cobrados ao preço normal de entrada (estimativa por excesso).
   */
  tokensCache?: number;
};

function validarTokens(nome: string, valor: number): void {
  if (!Number.isInteger(valor) || valor < 0) {
    throw new RangeError(`${nome} tem de ser um número inteiro igual ou maior que zero.`);
  }
}

/** Arredonda a 6 casas decimais (a coluna na base é numeric(10, 6)), sempre para cima. */
export function arredondarUsd(valor: number): number {
  return Math.ceil(Math.round(valor * 1e9) / 1e3) / 1e6;
}

export function calcularCustoUsd(uso: UsoTokens): number {
  const cache = uso.tokensCache ?? 0;
  validarTokens("tokensEntrada", uso.tokensEntrada);
  validarTokens("tokensSaida", uso.tokensSaida);
  validarTokens("tokensCache", cache);

  const preco = precoDoModelo(uso.modelo);
  const custo = ((uso.tokensEntrada + cache) * preco.entrada + uso.tokensSaida * preco.saida) / 1_000_000;
  return arredondarUsd(custo);
}

/**
 * Custo máximo que uma chamada pode ter: entrada estimada + todos os tokens de saída
 * permitidos (`max_tokens`). Serve de reserva antes da chamada, para os limites.
 */
export function custoMaximoPrevistoUsd(modelo: string, tokensEntradaEstimados: number, maxTokensSaida: number): number {
  return calcularCustoUsd({ modelo, tokensEntrada: tokensEntradaEstimados, tokensSaida: maxTokensSaida });
}

/** Formato curto para a interface: "$0,0123" abaixo de 1 cêntimo, "$1,50" acima. */
export function formatarUsd(valor: number): string {
  const casas = valor > 0 && valor < 0.01 ? 4 : 2;
  return `$${valor.toFixed(casas).replace(".", ",")}`;
}

/**
 * Reserva antes da chamada: usa o preço conservador, porque o servidor da Anthropic pode
 * responder com um modelo de recurso (fallback) mais caro do que o pedido.
 */
export function custoReservaUsd(tokensEntradaEstimados: number, maxTokensSaida: number): number {
  validarTokens("tokensEntradaEstimados", tokensEntradaEstimados);
  validarTokens("maxTokensSaida", maxTokensSaida);
  const custo = (tokensEntradaEstimados * PRECO_CONSERVADOR.entrada + maxTokensSaida * PRECO_CONSERVADOR.saida) / 1_000_000;
  return arredondarUsd(custo);
}

type TokensDaApi = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  cache_read_input_tokens?: number | null;
};

/** Forma mínima de `response.usage` da API (evita depender dos tipos do SDK numa função pura). */
export type UsoDaResposta = TokensDaApi & {
  iterations?: ReadonlyArray<TokensDaApi & { type: string; model?: string | null }> | null;
};

/**
 * Custo real de uma resposta. Quando há `usage.iterations` (por exemplo, tentativa recusada
 * + modelo de recurso), cada tentativa é cobrada ao preço do modelo que a executou.
 */
export function custoDaResposta(
  uso: UsoDaResposta,
  modeloPedido: string,
  modeloResposta: string
): { custoUsd: number; tokensEntrada: number; tokensSaida: number } {
  const partes: Array<{ modelo: string; tokens: TokensDaApi }> =
    uso.iterations && uso.iterations.length > 0
      ? uso.iterations.map((it) => ({ modelo: it.model ?? modeloPedido, tokens: it }))
      : [{ modelo: modeloResposta, tokens: uso }];

  let custo = 0;
  let entrada = 0;
  let saida = 0;
  for (const { modelo, tokens } of partes) {
    const tokensEntrada = tokens.input_tokens ?? 0;
    const tokensSaida = tokens.output_tokens ?? 0;
    const tokensCache = (tokens.cache_creation_input_tokens ?? 0) + (tokens.cache_read_input_tokens ?? 0);
    custo += calcularCustoUsd({ modelo, tokensEntrada, tokensSaida, tokensCache });
    entrada += tokensEntrada + tokensCache;
    saida += tokensSaida;
  }
  return { custoUsd: arredondarUsd(custo), tokensEntrada: entrada, tokensSaida: saida };
}

/**
 * Teto de coerência do custo (igual a `privado.teto_custo`): tokens × preço conservador.
 * A base recusa um custo acima deste valor (contrato de integridade, 3.4).
 */
export function tetoCustoUsd(tokensEntrada: number, tokensSaida: number): number {
  validarTokens("tokensEntrada", tokensEntrada);
  validarTokens("tokensSaida", tokensSaida);
  return Math.ceil(tokensEntrada * PRECO_CONSERVADOR.entrada + tokensSaida * PRECO_CONSERVADOR.saida) / 1_000_000;
}
