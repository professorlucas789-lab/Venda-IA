"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { terminarSessao } from "@/lib/use-produtos";

const ligacoes = [
  { href: "/", rotulo: "Painel" },
  { href: "/produtos", rotulo: "Produtos" },
  { href: "/assistente", rotulo: "IA" }
];

export function Navegacao() {
  const caminho = usePathname();
  const [aSair, setASair] = useState(false);

  if (caminho === "/login") return null;

  async function sair() {
    setASair(true);
    try {
      await terminarSessao();
    } finally {
      // Navegação completa: limpa da memória do navegador as páginas e dados da sessão anterior.
      window.location.replace("/login");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      {ligacoes.map((ligacao) => (
        <Link key={ligacao.href} href={ligacao.href} className="rounded-full px-3 py-2 text-muted hover:bg-panel hover:text-foreground">
          {ligacao.rotulo}
        </Link>
      ))}
      <Link
        href="/produtos/novo"
        className="ml-1 rounded-full bg-accent px-3 py-2 font-semibold text-background hover:bg-accent-strong"
      >
        + Novo
      </Link>
      <button
        type="button"
        onClick={sair}
        disabled={aSair}
        className="rounded-full px-3 py-2 text-muted hover:bg-panel hover:text-foreground disabled:opacity-50"
      >
        {aSair ? "A sair…" : "Sair"}
      </button>
    </div>
  );
}
