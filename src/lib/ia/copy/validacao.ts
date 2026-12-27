// Validação das respostas da IA (contrato MVP-1A, T1/T2) e dos objetos gravados.
//
// `validarConteudoCopy` e `validarParecerRevisor` seguem as mesmas regras, pela mesma ordem e
// com as mesmas mensagens que `privado.validar_conteudo_copy` / `privado.validar_parecer_revisor`
// (migração 20261221120000). Única diferença, intencional: aqui um texto só com espaços em
// branco de qualquer tipo (quebras de linha, tabs) é vazio; a base só retira espaços. O servidor
// é portanto igual ou mais exigente, e a base nunca recebe o que o servidor recusou.

import {
  LIMITES_COPY,
  type ConteudoCopy,
  type MotivoIA,
  type ParecerIA,
  type ParecerRevisor
} from "@/lib/ia/copy/esquemas";

type Objeto = Record<string, unknown>;

export function eObjeto(v: unknown): v is Objeto {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Comprimento em caracteres (pontos de código), como o `char_length` do PostgreSQL. */
function comprimento(s: string): number {
  return [...s].length;
}

function textoValido(v: unknown, max: number): boolean {
  return typeof v === "string" && v.trim().length >= 1 && comprimento(v) <= max;
}

/** null se o conteúdo é válido; caso contrário, o motivo (igual ao da base). */
export function validarConteudoCopy(p: unknown): string | null {
  if (!eObjeto(p)) return "conteúdo não é um objeto";
  if (p.versaoEsquema !== 1) return "versaoEsquema diferente de 1";

  if (!Array.isArray(p.headlines)) return "headlines em falta";
  const h = LIMITES_COPY.headlines;
  if (p.headlines.length < h.min || p.headlines.length > h.max) {
    return `são precisas ${h.min} a ${h.max} headlines (vieram ${p.headlines.length})`;
  }
  for (const el of p.headlines) {
    if (!textoValido(el, h.caracteres)) return `headline vazia ou com mais de ${h.caracteres} caracteres`;
  }

  if (!textoValido(p.anuncioCurto, LIMITES_COPY.anuncioCurto)) {
    return `anúncio curto vazio ou com mais de ${LIMITES_COPY.anuncioCurto} caracteres`;
  }
  if (!textoValido(p.anuncioLongo, LIMITES_COPY.anuncioLongo)) {
    return `anúncio longo vazio ou com mais de ${LIMITES_COPY.anuncioLongo} caracteres`;
  }
  if (!textoValido(p.mensagemWhatsapp, LIMITES_COPY.mensagemWhatsapp)) {
    return `mensagem de WhatsApp vazia ou com mais de ${LIMITES_COPY.mensagemWhatsapp} caracteres`;
  }

  if (!Array.isArray(p.objecoes)) return "objeções em falta";
  const o = LIMITES_COPY.objecoes;
  if (p.objecoes.length < o.min || p.objecoes.length > o.max) {
    return `são precisas ${o.min} a ${o.max} objeções (vieram ${p.objecoes.length})`;
  }
  for (const el of p.objecoes) {
    if (!eObjeto(el) || !textoValido(el.objecao, o.objecao) || !textoValido(el.resposta, o.resposta)) {
      return `objeção inválida (objeção 1–${o.objecao} e resposta 1–${o.resposta} caracteres)`;
    }
  }
  return null;
}

/** null se o parecer é válido; caso contrário, o motivo (igual ao da base). */
export function validarParecerRevisor(p: unknown): string | null {
  if (!eObjeto(p)) return "parecer não é um objeto";
  if (p.versaoEsquema !== 1) return "versaoEsquema diferente de 1";
  if (p.resultado !== "aprovado" && p.resultado !== "reprovado") return "resultado do parecer inválido";
  if (typeof p.revistoEm !== "string") return "revistoEm em falta";

  const regras = p.regras;
  if (
    !eObjeto(regras) ||
    !Array.isArray(regras.termosRisco) ||
    !Array.isArray(regras.palavrasProibidasMarca) ||
    !Array.isArray(regras.precosDivergentes)
  ) {
    return "regras do parecer incompletas";
  }
  const falhasRegras =
    regras.termosRisco.length + regras.palavrasProibidasMarca.length + regras.precosDivergentes.length;

  const ia = p.ia;
  if (ia === null || ia === undefined) {
    if (falhasRegras === 0) return "camada de IA em falta com as regras aprovadas";
    if (p.resultado !== "reprovado") return "parecer aprovado sem a camada de IA";
    return null;
  }

  if (!eObjeto(ia) || (ia.resultado !== "aprovado" && ia.resultado !== "reprovado") || !Array.isArray(ia.motivos)) {
    return "camada de IA do parecer inválida";
  }
  if (p.resultado === "aprovado" && (falhasRegras > 0 || ia.resultado !== "aprovado")) {
    return "parecer aprovado com falhas nas regras ou na IA";
  }
  if (p.resultado === "reprovado" && falhasRegras === 0 && ia.resultado === "aprovado") {
    return "parecer reprovado sem nenhuma falha";
  }
  return null;
}

// ——— Respostas da API ———

/** Partes da resposta da API usadas na validação (sem depender dos tipos do SDK). */
export type RespostaIA = {
  stopReason: string | null;
  /** Texto dos blocos `text` da resposta, concatenado. */
  texto: string;
};

export type Interpretacao<T> = { ok: true; valor: T } | { ok: false; motivo: string };

export const MOTIVO_CORTADA =
  "A resposta da IA foi cortada antes do fim (limite de tamanho). Tente de novo; se repetir, encurte a promessa e o público.";
export const MOTIVO_RECUSA = "A IA recusou escrever estes textos. Reveja a promessa e as provas do produto e tente de novo.";
export const MOTIVO_JSON = "A resposta da IA não veio no formato esperado (JSON inválido).";

export function verificarFim(r: RespostaIA): string | null {
  if (r.stopReason === "max_tokens") return MOTIVO_CORTADA;
  if (r.stopReason === "refusal") return MOTIVO_RECUSA;
  if (r.stopReason !== "end_turn") return `A resposta da IA terminou de forma inesperada (${r.stopReason ?? "sem motivo"}).`;
  return null;
}

export function lerJson(texto: string): Interpretacao<unknown> {
  try {
    return { ok: true, valor: JSON.parse(texto) as unknown };
  } catch {
    return { ok: false, motivo: MOTIVO_JSON };
  }
}

/** T1/T2: transforma a resposta do Copywriter em `ConteudoCopy` válido, ou devolve o motivo da falha. */
export function interpretarRespostaCopy(r: RespostaIA): Interpretacao<ConteudoCopy> {
  const fim = verificarFim(r);
  if (fim) return { ok: false, motivo: fim };
  const json = lerJson(r.texto);
  if (!json.ok) return json;
  if (!eObjeto(json.valor)) return { ok: false, motivo: "Textos inválidos: conteúdo não é um objeto" };

  const v = json.valor;
  const conteudo = {
    versaoEsquema: 1 as const,
    headlines: v.headlines,
    anuncioCurto: v.anuncioCurto,
    anuncioLongo: v.anuncioLongo,
    mensagemWhatsapp: v.mensagemWhatsapp,
    objecoes: Array.isArray(v.objecoes)
      ? v.objecoes.map((o) => (eObjeto(o) ? { objecao: o.objecao, resposta: o.resposta } : o))
      : v.objecoes
  };
  const motivo = validarConteudoCopy(conteudo);
  if (motivo) return { ok: false, motivo: `Textos inválidos: ${motivo}` };
  return { ok: true, valor: conteudo as ConteudoCopy };
}

/** Camada 2 do Revisor: valida a resposta da IA. Um "reprovado" tem de trazer pelo menos um motivo. */
export function interpretarRespostaRevisor(r: RespostaIA): Interpretacao<ParecerIA> {
  const fim = verificarFim(r);
  if (fim) return { ok: false, motivo: fim };
  const json = lerJson(r.texto);
  if (!json.ok) return json;
  const v = json.valor;
  const invalido = { ok: false as const, motivo: "Parecer da IA inválido." };
  if (!eObjeto(v) || (v.resultado !== "aprovado" && v.resultado !== "reprovado") || !Array.isArray(v.motivos)) {
    return invalido;
  }
  const motivos: MotivoIA[] = [];
  for (const m of v.motivos) {
    if (!eObjeto(m) || !textoValido(m.campo, 200) || !textoValido(m.motivo, 1000) || typeof m.trecho !== "string") {
      return invalido;
    }
    const item: MotivoIA = { campo: m.campo as string, trecho: m.trecho, motivo: m.motivo as string };
    if (typeof m.sugestao === "string" && m.sugestao.trim()) item.sugestao = m.sugestao;
    motivos.push(item);
  }
  if (v.resultado === "reprovado" && motivos.length === 0) {
    return { ok: false, motivo: "Parecer da IA reprovado sem motivos." };
  }
  return { ok: true, valor: { resultado: v.resultado, motivos } };
}

/**
 * Junta as duas camadas num parecer coerente. O resultado é sempre calculado aqui
 * (aprovado ⇔ zero falhas nas regras e IA aprovada); nunca vem da IA.
 */
export function montarParecer(
  regras: ParecerRevisor["regras"],
  ia: ParecerIA | null,
  revistoEm: Date
): ParecerRevisor {
  const falhas = regras.termosRisco.length + regras.palavrasProibidasMarca.length + regras.precosDivergentes.length;
  if (ia === null && falhas === 0) {
    throw new Error("A camada de IA é obrigatória quando as regras não encontram falhas.");
  }
  const aprovado = falhas === 0 && ia?.resultado === "aprovado";
  return {
    versaoEsquema: 1,
    resultado: aprovado ? "aprovado" : "reprovado",
    regras,
    ia,
    revistoEm: revistoEm.toISOString()
  };
}
