import { ROTULOS_DECISAO, ROTULOS_ESTADO, ROTULOS_TIPO } from "@/lib/formatacao";
import type { Decisao, EstadoProduto, TipoProduto } from "@/types";

const CORES_DECISAO: Record<Decisao, string> = {
  testar: "bg-accent/15 text-accent",
  rever: "bg-amber-400/15 text-amber-300",
  descartar: "bg-red-500/15 text-red-300"
};

export function SeloDecisao({ decisao }: { decisao: Decisao }) {
  return (
    <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${CORES_DECISAO[decisao]}`}>
      {ROTULOS_DECISAO[decisao]}
    </span>
  );
}

export function SeloScore({ score, decisao }: { score: number; decisao: Decisao }) {
  return (
    <span
      className={`inline-flex min-w-12 justify-center rounded-xl px-2 py-1 text-lg font-semibold tabular-nums ${CORES_DECISAO[decisao]}`}
      title="Score de oportunidade (0 a 100)"
    >
      {score}
    </span>
  );
}

export function SeloEstado({ estado }: { estado: EstadoProduto }) {
  return (
    <span className="inline-flex rounded-full border border-border px-3 py-1 text-xs text-muted">
      {ROTULOS_ESTADO[estado]}
    </span>
  );
}

export function SeloTipo({ tipo }: { tipo: TipoProduto }) {
  return (
    <span className="inline-flex rounded-full bg-panel-strong px-3 py-1 text-xs text-muted">{ROTULOS_TIPO[tipo]}</span>
  );
}
