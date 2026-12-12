"use client";

import { useState } from "react";
import { recarregarProdutos, type EstadoArmazenamento } from "@/lib/use-produtos";

/** Mostra "a carregar", o erro de ligação (com nova tentativa) ou o aviso de registos inválidos. */
export function EstadoArmazenamentoAviso({ estado }: { estado: EstadoArmazenamento }) {
  const [aTentar, setATentar] = useState(false);

  if (estado.estado === "carregando") {
    return <p className="py-10 text-center text-sm text-muted">A carregar os produtos…</p>;
  }

  if (estado.estado === "erro") {
    return (
      <div role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm">
        <p className="font-semibold text-red-300">Não foi possível carregar os produtos</p>
        <p className="mt-2 text-muted">{estado.mensagem}</p>
        <button
          type="button"
          disabled={aTentar}
          onClick={async () => {
            setATentar(true);
            await recarregarProdutos();
            setATentar(false);
          }}
          className="mt-4 rounded-full border border-border px-4 py-2 font-semibold hover:bg-panel disabled:opacity-50"
        >
          {aTentar ? "A tentar…" : "Tentar outra vez"}
        </button>
      </div>
    );
  }

  if (estado.invalidos > 0) {
    return (
      <div role="alert" className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-200">
        {estado.invalidos} produto(s) na nuvem têm dados inválidos e não aparecem na lista. Os restantes estão intactos.
      </div>
    );
  }

  return null;
}
