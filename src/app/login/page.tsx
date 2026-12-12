import type { Metadata } from "next";
import { FormularioLogin } from "@/components/sessao/formulario-login";

export const metadata: Metadata = { title: "Entrar · VendaFlow" };

/** Só aceita caminhos internos ("/produtos"), para evitar redirecionamentos para outros sites. */
function destinoSeguro(valor: string | string[] | undefined): string {
  const caminho = Array.isArray(valor) ? valor[0] : valor;
  if (!caminho || !caminho.startsWith("/") || caminho.startsWith("//") || caminho.startsWith("/\\")) return "/";
  return caminho;
}

export default async function PaginaLogin({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { seguinte } = await searchParams;
  return (
    <div className="mx-auto grid max-w-sm gap-6 py-8">
      <div>
        <h1 className="text-3xl font-semibold tracking-[-0.04em]">Entrar</h1>
        <p className="mt-2 text-sm text-muted">Use o email e a palavra-passe criados no Supabase.</p>
      </div>
      <FormularioLogin seguinte={destinoSeguro(seguinte)} />
    </div>
  );
}
