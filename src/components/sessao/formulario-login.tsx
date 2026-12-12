"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { clienteSupabase } from "@/lib/supabase/cliente";
import { mensagemDeErro } from "@/lib/supabase/mapeamento";

/** Traduz os erros de autenticação mais comuns. */
function mensagemDeLogin(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : String((erro as { message?: unknown })?.message ?? erro);
  if (/invalid login credentials/i.test(texto)) return "Email ou palavra-passe incorretos.";
  if (/email not confirmed/i.test(texto)) return "Este email ainda não foi confirmado no Supabase.";
  if (/rate limit|too many/i.test(texto)) return "Demasiadas tentativas. Espere alguns minutos e tente outra vez.";
  return mensagemDeErro(erro);
}

const estiloCampo =
  "mt-2 w-full min-w-0 rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-accent";

export function FormularioLogin({ seguinte }: { seguinte: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [palavraPasse, setPalavraPasse] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [aEntrar, setAEntrar] = useState(false);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (!email.trim() || !palavraPasse) {
      setErro("Preencha o email e a palavra-passe.");
      return;
    }
    setErro(null);
    setAEntrar(true);
    try {
      const { error } = await clienteSupabase().auth.signInWithPassword({ email: email.trim(), password: palavraPasse });
      if (error) throw error;
      // refresh: o servidor passa a ver o cookie da sessão antes de mostrar a página seguinte.
      router.replace(seguinte);
      router.refresh();
    } catch (e) {
      setErro(mensagemDeLogin(e));
      setAEntrar(false);
    }
  }

  return (
    <form onSubmit={entrar} noValidate className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
      <div>
        <label htmlFor="email" className="text-sm font-medium">
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={estiloCampo}
        />
      </div>
      <div>
        <label htmlFor="palavra-passe" className="text-sm font-medium">
          Palavra-passe
        </label>
        <input
          id="palavra-passe"
          type="password"
          autoComplete="current-password"
          value={palavraPasse}
          onChange={(e) => setPalavraPasse(e.target.value)}
          className={estiloCampo}
        />
      </div>
      {erro && (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {erro}
        </p>
      )}
      <button
        type="submit"
        disabled={aEntrar}
        className="rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong disabled:opacity-50"
      >
        {aEntrar ? "A entrar…" : "Entrar"}
      </button>
    </form>
  );
}
