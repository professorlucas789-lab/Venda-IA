import type { CriterioAvaliado, CriterioScore, Decisao, EstadoProduto, TipoProduto } from "@/types";

const formatadorKz = new Intl.NumberFormat("pt-AO", {
  style: "currency",
  currency: "AOA",
  maximumFractionDigits: 2,
  minimumFractionDigits: 0
});

export function formatarKz(valor: number): string {
  return formatadorKz.format(valor).replace("AOA", "Kz").trim();
}

const formatadorPercent = new Intl.NumberFormat("pt-AO", { style: "percent", maximumFractionDigits: 1 });

/** Recebe uma proporção (0,4) e devolve "40%". */
export function formatarPercent(proporcao: number): string {
  return formatadorPercent.format(proporcao);
}

export function formatarData(iso: string): string {
  return new Intl.DateTimeFormat("pt-AO", { dateStyle: "medium" }).format(new Date(iso));
}

export const ROTULOS_TIPO: Record<TipoProduto, string> = {
  fisico: "Físico",
  suplemento: "Suplemento",
  infoproduto: "Infoproduto"
};

export const ROTULOS_ESTADO: Record<EstadoProduto, string> = {
  ideia: "Ideia",
  em_analise: "Em análise",
  aprovado: "Aprovado",
  em_teste: "Em teste",
  escalar: "Escalar",
  descartado: "Descartado"
};

export const ROTULOS_DECISAO: Record<Decisao, string> = {
  testar: "Testar",
  rever: "Rever",
  descartar: "Descartar"
};

export const ROTULOS_CRITERIO: Record<CriterioScore, string> = {
  margem: "Margem por venda",
  procura: "Procura",
  dor: "Dor / urgência",
  criativo: "Potencial de criativo",
  concorrencia: "Concorrência",
  riscoPoliticas: "Risco de políticas Meta",
  riscoLogistico: "Risco logístico"
};

/** O que significa 1 e 5 em cada critério. Em todos, 5 é o melhor cenário. */
export const AJUDA_CRITERIO: Record<CriterioAvaliado, { um: string; cinco: string }> = {
  procura: { um: "Quase ninguém procura", cinco: "Muita gente já procura e compra" },
  dor: { um: "Problema fraco ou adiável", cinco: "Problema forte e imediato" },
  criativo: { um: "Difícil de mostrar em vídeo", cinco: "Fácil de demonstrar (antes/depois)" },
  concorrencia: { um: "Muitos a anunciar o mesmo", cinco: "Pouca concorrência" },
  riscoPoliticas: { um: "Risco alto de anúncio reprovado", cinco: "Risco baixo" },
  riscoLogistico: { um: "Frágil, pesado ou stock incerto", cinco: "Fácil de entregar" }
};
