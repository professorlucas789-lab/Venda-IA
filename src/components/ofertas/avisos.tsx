import type { TermoRisco } from "@/lib/politicas-meta";
import type { Alerta } from "@/types";

export function ListaAlertas({ alertas }: { alertas: Alerta[] }) {
  return (
    <>
      {alertas.map((alerta) => (
        <p
          key={alerta.mensagem}
          role="alert"
          className={`rounded-2xl border p-4 text-sm ${
            alerta.tipo === "bloqueio"
              ? "border-red-500/40 bg-red-500/10 text-red-300"
              : "border-amber-400/40 bg-amber-400/10 text-amber-200"
          }`}
        >
          {alerta.tipo === "bloqueio" ? "⛔ " : "⚠ "}
          {alerta.mensagem}
        </p>
      ))}
    </>
  );
}

export function AvisoMeta({ termos }: { termos: TermoRisco[] }) {
  if (termos.length === 0) return null;
  return (
    <div data-testid="aviso-meta" className="rounded-2xl border border-amber-400/40 bg-amber-400/10 p-4 text-sm text-amber-200">
      <p className="font-semibold">⚠ Termos com risco de reprovação na Meta</p>
      <ul className="mt-2 grid gap-1">
        {termos.map((t) => (
          <li key={`${t.encontrado}-${t.motivo}`} className="break-words">
            <strong>“{t.encontrado}”</strong>: {t.motivo}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs">Reescreva antes de publicar. Esta verificação não substitui a revisão da Meta.</p>
    </div>
  );
}
