"use client";

import { useState } from "react";
import { nomeFicheiroExportacao } from "@/lib/armazenamento";
import {
  descarregarFicheiro,
  limparDadosDanificados,
  type EstadoArmazenamento
} from "@/lib/use-produtos";

/** Mostra "a carregar" ou o erro de armazenamento. Devolve null quando os dados estão prontos. */
export function EstadoArmazenamentoAviso({ estado }: { estado: EstadoArmazenamento }) {
  const [copiaFeita, setCopiaFeita] = useState(false);

  if (estado.estado === "carregando") {
    return <p className="py-10 text-center text-sm text-muted">A carregar os produtos…</p>;
  }

  if (estado.estado === "erro") {
    return (
      <div role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-sm">
        <p className="font-semibold text-red-300">Não foi possível ler os dados</p>
        <p className="mt-2 text-muted">{estado.mensagem}</p>
        {estado.conteudoBruto && (
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              className="rounded-full border border-border px-4 py-2 font-semibold hover:bg-panel"
              onClick={() => {
                descarregarFicheiro(`danificado-${nomeFicheiroExportacao()}`, estado.conteudoBruto);
                setCopiaFeita(true);
              }}
            >
              1. Descarregar cópia dos dados
            </button>
            <button
              type="button"
              disabled={!copiaFeita}
              className="rounded-full border border-red-500/50 px-4 py-2 font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => {
                if (window.confirm("Apagar os dados danificados deste navegador? A cópia descarregada fica consigo.")) {
                  limparDadosDanificados();
                }
              }}
            >
              2. Limpar e recomeçar
            </button>
          </div>
        )}
      </div>
    );
  }

  if (estado.invalidos > 0) {
    return (
      <div role="alert" className="mb-6 rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-200">
        {estado.invalidos} registo(s) guardado(s) estão inválidos e não aparecem na lista. Serão descartados na próxima
        alteração. Os restantes produtos estão intactos.
      </div>
    );
  }

  return null;
}
