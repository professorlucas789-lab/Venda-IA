import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configSupabase } from "@/lib/supabase/config";

/**
 * Cliente do Supabase para o servidor (rotas e componentes de servidor), com a sessão do
 * utilizador lida dos cookies. Usa a chave publicável: o RLS continua a proteger os dados.
 */
export async function clienteSupabaseServidor() {
  const { url, chave } = configSupabase();
  const loja = await cookies();
  return createServerClient(url, chave, {
    cookies: {
      getAll() {
        return loja.getAll();
      },
      setAll(lista) {
        try {
          lista.forEach(({ name, value, options }) => loja.set(name, value, options));
        } catch {
          // Componentes de servidor não podem escrever cookies; o proxy renova a sessão.
        }
      }
    }
  });
}

/** Id do utilizador com sessão válida (assinatura verificada), ou null. */
export async function utilizadorAutenticado(supabase: Awaited<ReturnType<typeof clienteSupabaseServidor>>): Promise<string | null> {
  try {
    const { data } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    return typeof sub === "string" && sub ? sub : null;
  } catch {
    return null;
  }
}
