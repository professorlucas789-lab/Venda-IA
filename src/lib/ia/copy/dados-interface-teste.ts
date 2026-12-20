// Fixtures partilhadas pelos testes da interface (1B4).
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";
import type { PrevisaoUI, VersaoUI } from "@/lib/ia/copy/interface";

export const CONTEUDO: ConteudoCopy = {
  versaoEsquema: 1,
  headlines: ["Cabelo liso em casa", "Leve 2 por 25 000 Kz", "Pague só na entrega"],
  anuncioCurto: "Kit com 2 escovas por 25 000 Kz.",
  anuncioLongo: "Cabelo liso sem sair de casa.",
  mensagemWhatsapp: "Olá, quero o kit de 2.",
  objecoes: [
    { objecao: "É caro?", resposta: "Sai a 12 500 Kz por escova." },
    { objecao: "Demora?", resposta: "Entregamos em 48 horas." },
    { objecao: "Funciona?", resposta: "Tem garantia de 7 dias." }
  ]
};

const REGRAS_VAZIAS = { termosRisco: [], palavrasProibidasMarca: [], precosDivergentes: [] };

export const PARECER_OK: ParecerRevisor = { versaoEsquema: 1, resultado: "aprovado", regras: REGRAS_VAZIAS, ia: { resultado: "aprovado", motivos: [] }, revistoEm: "2026-12-21T10:00:00Z" };

export const PARECER_REPROVADO: ParecerRevisor = {
  versaoEsquema: 1,
  resultado: "reprovado",
  regras: { ...REGRAS_VAZIAS, termosRisco: [{ campo: "anuncioCurto", encontrado: "cura", motivo: "Promessa de saúde proibida na Meta" }] },
  ia: null,
  revistoEm: "2026-12-21T10:00:00Z"
};

export const PREVISAO: PrevisaoUI = { bloqueio: null, avisos: [], estimadoUsd: 0.086, maximoUsd: 0.41007, cabe: true, motivo: null };

let n = 0;
export function versao(extra: Partial<VersaoUI> = {}): VersaoUI {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    grupoId: "55555555-5555-4555-8555-555555555555",
    versao: 1,
    motivoVersao: "inicial",
    estado: "aguarda_aprovacao",
    conteudo: CONTEUDO,
    parecer: PARECER_OK,
    comentario: null,
    motivoFalha: null,
    criadoEm: "2026-12-21T10:00:00Z",
    custos: { autorizadoUsd: 0.41, efetivoUsd: 0.09 },
    ...extra
  };
}

/** Grupo com `n` correções: versão 1 inicial + n correções; a última com o estado dado. */
export function grupoComCorrecoes(nCorrecoes: number, estado: VersaoUI["estado"]): VersaoUI[] {
  const vs = [versao({ estado: "corrigir" })];
  for (let i = 1; i <= nCorrecoes; i += 1) {
    vs.push(versao({ versao: i + 1, motivoVersao: "correcao", estado: i === nCorrecoes ? estado : "corrigir" }));
  }
  return vs.reverse();
}
