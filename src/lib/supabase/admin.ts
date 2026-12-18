import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente do Supabase com a chave SECRETA (papel `service_role`). Único sítio do código que lê
 * `SUPABASE_SECRET_KEY` (contrato de integridade, 6.7).
 *
 * Regras:
 * - só no servidor (`server-only`); a variável nunca tem prefixo NEXT_PUBLIC_;
 * - serve APENAS para chamar as funções financeiras (`reservar_execucao`, `iniciar_execucao`,
 *   `concluir_execucao`, `falhar_execucao`) e para ler o gasto global;
 * - o `user_id` enviado a essas funções vem sempre de `getClaims()` (6.6), nunca do pedido.
 *
 * Em Preview e Development a variável tem a chave do projeto de TESTES. Em Production ainda não
 * existe: sem ela, o teste de ligação recusa com uma mensagem clara e nada é gasto.
 */

let cache: SupabaseClient | null = null;

export function adminConfigurado(): boolean {
  return Boolean(process.env.SUPABASE_SECRET_KEY?.trim() && process.env.NEXT_PUBLIC_SUPABASE_URL?.trim());
}

export function clienteSupabaseAdmin(): SupabaseClient {
  if (cache) return cache;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const chave = process.env.SUPABASE_SECRET_KEY?.trim();
  if (!url || !chave) {
    throw new Error("SUPABASE_SECRET_KEY não está configurada no servidor.");
  }
  cache = createClient(url, chave, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  });
  return cache;
}
