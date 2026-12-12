"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { configSupabase } from "@/lib/supabase/config";

let cliente: SupabaseClient | undefined;

/** Cliente para o navegador (uma instância partilhada). A sessão vive em cookies, lidos também pelo proxy. */
export function clienteSupabase(): SupabaseClient {
  if (!cliente) {
    const { url, chave } = configSupabase();
    cliente = createBrowserClient(url, chave);
  }
  return cliente;
}
