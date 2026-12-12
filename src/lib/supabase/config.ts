/**
 * Configuração pública do Supabase. As duas variáveis são públicas por natureza (vão para o navegador);
 * a proteção dos dados é feita pelo RLS na base. Nunca usar aqui a chave secreta (service_role / sb_secret_…).
 *
 * Os nomes têm de aparecer literalmente (process.env.NEXT_PUBLIC_…) para o Next.js os incluir no build.
 */
export function configSupabase(): { url: string; chave: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !chave) {
    throw new Error(
      "Supabase não configurado: defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY no ficheiro .env.local (ver .env.example)."
    );
  }
  return { url, chave };
}
