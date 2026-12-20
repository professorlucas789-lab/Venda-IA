// Tipos e esquemas JSON do Copywriter e do Revisor (contrato MVP-1A, secção 2.1).
// Os limites coincidem com `privado.validar_conteudo_copy` e `privado.validar_parecer_revisor`
// (migração 20261221120000). A base valida outra vez (defesa em profundidade).

export const LIMITES_COPY = {
  headlines: { min: 3, max: 5, caracteres: 120 },
  anuncioCurto: 300,
  anuncioLongo: 2200,
  mensagemWhatsapp: 500,
  objecoes: { min: 3, max: 8, objecao: 200, resposta: 600 }
} as const;

export type ObjecaoCopy = { objecao: string; resposta: string };

export type ConteudoCopy = {
  versaoEsquema: 1;
  headlines: string[];
  anuncioCurto: string;
  anuncioLongo: string;
  mensagemWhatsapp: string;
  objecoes: ObjecaoCopy[];
};

export type FalhaTermoRisco = { campo: string; encontrado: string; motivo: string };
export type FalhaPalavraProibida = { campo: string; palavra: string };
export type FalhaPreco = { campo: string; encontrado: string; esperado: string };

export type RegrasParecer = {
  termosRisco: FalhaTermoRisco[];
  palavrasProibidasMarca: FalhaPalavraProibida[];
  precosDivergentes: FalhaPreco[];
};

export type MotivoIA = { campo: string; trecho: string; motivo: string; sugestao?: string };

export type ParecerIA = {
  resultado: "aprovado" | "reprovado";
  motivos: MotivoIA[];
};

export type ParecerRevisor = {
  versaoEsquema: 1;
  resultado: "aprovado" | "reprovado";
  regras: RegrasParecer;
  /** null só quando a camada 1 já reprovou (poupa a chamada à IA). */
  ia: ParecerIA | null;
  /** ISO 8601. */
  revistoEm: string;
};

/**
 * Esquema da resposta do Copywriter para `output_config.format`. Os comprimentos e
 * quantidades ficam nas descrições e no validador próprio: o formato estruturado garante
 * a forma, não os limites.
 */
export const ESQUEMA_RESPOSTA_COPY = {
  type: "object",
  additionalProperties: false,
  required: ["headlines", "anuncioCurto", "anuncioLongo", "mensagemWhatsapp", "objecoes"],
  properties: {
    headlines: {
      type: "array",
      description: `De ${LIMITES_COPY.headlines.min} a ${LIMITES_COPY.headlines.max} headlines, cada uma com até ${LIMITES_COPY.headlines.caracteres} caracteres.`,
      items: { type: "string" }
    },
    anuncioCurto: { type: "string", description: `Até ${LIMITES_COPY.anuncioCurto} caracteres.` },
    anuncioLongo: { type: "string", description: `Até ${LIMITES_COPY.anuncioLongo} caracteres.` },
    mensagemWhatsapp: {
      type: "string",
      description: `Mensagem inicial que o cliente envia ao vendedor, até ${LIMITES_COPY.mensagemWhatsapp} caracteres.`
    },
    objecoes: {
      type: "array",
      description: `De ${LIMITES_COPY.objecoes.min} a ${LIMITES_COPY.objecoes.max} objeções com resposta.`,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["objecao", "resposta"],
        properties: {
          objecao: { type: "string", description: `Até ${LIMITES_COPY.objecoes.objecao} caracteres.` },
          resposta: { type: "string", description: `Até ${LIMITES_COPY.objecoes.resposta} caracteres.` }
        }
      }
    }
  }
} as const;

/** Esquema da camada 2 do Revisor (IA). */
export const ESQUEMA_RESPOSTA_REVISOR = {
  type: "object",
  additionalProperties: false,
  required: ["resultado", "motivos"],
  properties: {
    resultado: { type: "string", enum: ["aprovado", "reprovado"] },
    motivos: {
      type: "array",
      description: "Vazio quando aprovado. Um item por problema encontrado.",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["campo", "trecho", "motivo", "sugestao"],
        properties: {
          campo: { type: "string" },
          trecho: { type: "string" },
          motivo: { type: "string" },
          sugestao: { type: "string", description: "Texto alternativo; vazio se não houver." }
        }
      }
    }
  }
} as const;

/** Campos do conteúdo com o texto, pela ordem em que aparecem (nomes usados nos pareceres). */
export function camposDoConteudo(conteudo: ConteudoCopy): Array<{ campo: string; texto: string }> {
  return [
    ...conteudo.headlines.map((texto, i) => ({ campo: `headlines[${i}]`, texto })),
    { campo: "anuncioCurto", texto: conteudo.anuncioCurto },
    { campo: "anuncioLongo", texto: conteudo.anuncioLongo },
    { campo: "mensagemWhatsapp", texto: conteudo.mensagemWhatsapp },
    ...conteudo.objecoes.flatMap((o, i) => [
      { campo: `objecoes[${i}].objecao`, texto: o.objecao },
      { campo: `objecoes[${i}].resposta`, texto: o.resposta }
    ])
  ];
}
