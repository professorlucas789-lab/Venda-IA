import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ChaveIAEmFaltaError } from "@/lib/ia/erros";

// A chave só existe no servidor (variável sem prefixo NEXT_PUBLIC_). Nunca é enviada ao navegador
// nem gravada na base. Ver .env.example.

export function chaveIAConfigurada(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY?.trim());
}

/**
 * Cliente da Anthropic. O SDK já repete automaticamente (2 vezes) os erros temporários
 * (429, 5xx, falhas de rede); não acrescentar outro ciclo de repetições por cima.
 */
export function clienteIA(opcoes: { timeout?: number; maxRetries?: number } = {}): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new ChaveIAEmFaltaError();
  return new Anthropic({ apiKey, timeout: opcoes.timeout ?? 45_000, maxRetries: opcoes.maxRetries ?? 2 });
}
