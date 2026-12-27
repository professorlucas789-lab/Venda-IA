// Tipos e esquema JSON da proposta de oferta (plano MVP-1C, secção 3).
//
// `propostas` só tem os campos que podem ir para o formulário. Tudo o que é compromisso com o
// cliente (bónus, garantia) ou pertence ao produto (provas, público, restrições) fica em
// `sugestoes` e nunca entra sozinho na oferta (D-1C-2 e D-1C-3).

import { ANGULOS_OFERTA, type AnguloOferta, type Objecao } from "@/types";
import type { CampoTexto } from "@/lib/ia/copy/revisor-regras";

/** Cabem nos limites do formulário (`validacao-oferta.ts`); há um teste que o confirma. */
export const LIMITES_PROPOSTA = {
  nome: 80,
  headline: 120,
  promessa: 300,
  objecoes: { min: 3, max: 5, objecao: 150, resposta: 400 },
  sugestoes: { bonus: 2, garantias: 2, provasEmFalta: 5, item: 250, texto: 400 }
} as const;

export type PropostaOferta = {
  angulo: AnguloOferta;
  nome: string;
  headline: string;
  promessa: string;
  objecoes: Objecao[];
};

export type SugestoesOferta = {
  /** Só entram na oferta com um clique do utilizador, que confirma que os pode cumprir. */
  bonus: string[];
  garantias: string[];
  /** O que falta recolher; nunca uma prova escrita pela IA. */
  provasEmFalta: string[];
  /** Melhorias para copiar para o produto; vazio se não houver. */
  publico: string;
  restricoes: string;
};

export type RespostaProposta = {
  versaoEsquema: 1;
  /** Uma por ângulo, sempre pela ordem de `ANGULOS_OFERTA`. */
  propostas: PropostaOferta[];
  sugestoes: SugestoesOferta;
};

const l = LIMITES_PROPOSTA;

function lista(description: string) {
  return { type: "array", description, items: { type: "string" } } as const;
}

export const ESQUEMA_RESPOSTA_PROPOSTA = {
  type: "object",
  additionalProperties: false,
  required: ["propostas", "sugestoes"],
  properties: {
    propostas: {
      type: "array",
      description: "Exactamente duas propostas: uma com o ângulo dor e outra com o ângulo desejo.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["angulo", "nome", "headline", "promessa", "objecoes"],
        properties: {
          angulo: { type: "string", enum: [...ANGULOS_OFERTA] },
          nome: { type: "string", description: `Nome interno curto, até ${l.nome} caracteres.` },
          headline: { type: "string", description: `Até ${l.headline} caracteres.` },
          promessa: { type: "string", description: `Até ${l.promessa} caracteres.` },
          objecoes: {
            type: "array",
            description: `De ${l.objecoes.min} a ${l.objecoes.max} objeções com resposta.`,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["objecao", "resposta"],
              properties: {
                objecao: { type: "string", description: `Até ${l.objecoes.objecao} caracteres.` },
                resposta: { type: "string", description: `Até ${l.objecoes.resposta} caracteres.` }
              }
            }
          }
        }
      }
    },
    sugestoes: {
      type: "object",
      additionalProperties: false,
      required: ["bonus", "garantias", "provasEmFalta", "publico", "restricoes"],
      properties: {
        bonus: lista(`Até ${l.sugestoes.bonus} ideias de bónus, cada uma até ${l.sugestoes.item} caracteres.`),
        garantias: lista(`Até ${l.sugestoes.garantias} ideias de garantia, cada uma até ${l.sugestoes.item} caracteres.`),
        provasEmFalta: lista(
          `Até ${l.sugestoes.provasEmFalta} provas que o vendedor deve recolher, cada uma até ${l.sugestoes.item} caracteres.`
        ),
        publico: { type: "string", description: `Público mais preciso, até ${l.sugestoes.texto} caracteres; vazio se não houver melhoria.` },
        restricoes: { type: "string", description: `Restrições a acrescentar, até ${l.sugestoes.texto} caracteres; vazio se não houver.` }
      }
    }
  }
} as const;

/** Campos que podem ir para o formulário. */
export function camposDaProposta(p: PropostaOferta): CampoTexto[] {
  return [
    { campo: "nome", texto: p.nome },
    { campo: "headline", texto: p.headline },
    { campo: "promessa", texto: p.promessa },
    ...p.objecoes.flatMap((o, i) => [
      { campo: `objecoes.${i}.objecao`, texto: o.objecao },
      { campo: `objecoes.${i}.resposta`, texto: o.resposta }
    ])
  ];
}

export function camposDasSugestoes(s: SugestoesOferta): CampoTexto[] {
  return [
    ...s.bonus.map((texto, i) => ({ campo: `bonus.${i}`, texto })),
    ...s.garantias.map((texto, i) => ({ campo: `garantias.${i}`, texto })),
    ...s.provasEmFalta.map((texto, i) => ({ campo: `provasEmFalta.${i}`, texto })),
    { campo: "publico", texto: s.publico },
    { campo: "restricoes", texto: s.restricoes }
  ];
}
