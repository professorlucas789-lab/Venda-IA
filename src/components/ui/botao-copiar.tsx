"use client";

import { useEffect, useRef, useState } from "react";

/** Copia pelo método antigo (para navegadores sem Clipboard API ou fora de HTTPS). */
function copiarComSelecao(texto: string): boolean {
  const area = document.createElement("textarea");
  area.value = texto;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(area);
  return ok;
}

type Estado = "parado" | "copiado" | "falhou";

export function BotaoCopiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [estado, setEstado] = useState<Estado>("parado");
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (temporizador.current) clearTimeout(temporizador.current);
  }, []);

  async function copiar() {
    let ok = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(texto);
        ok = true;
      }
    } catch {
      ok = false;
    }
    if (!ok) ok = copiarComSelecao(texto);
    setEstado(ok ? "copiado" : "falhou");
    if (temporizador.current) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setEstado("parado"), ok ? 2000 : 6000);
  }

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => void copiar()}
        className="inline-flex justify-center rounded-full border border-border px-4 py-2 text-xs font-semibold hover:bg-panel-strong"
      >
        {estado === "copiado" ? "Copiado ✓" : rotulo}
      </button>
      {estado === "falhou" && (
        <span role="alert" className="text-xs text-red-300">
          Não foi possível copiar. Selecione o texto e copie à mão.
        </span>
      )}
    </span>
  );
}
