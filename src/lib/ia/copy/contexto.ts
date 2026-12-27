// Contexto de mercado dos agentes (contrato MVP-1A, secção 5).
//
// ÚNICO módulo onde o país, a língua e a moeda são escritos por extenso. Os agentes
// recebem o `ContextoMercado` como parâmetro e pedem aqui as descrições e a formatação.
// No MVP só existe um contexto suportado; outro é recusado (multi-país fica para a P6).

export type ContextoMercado = {
  /** ISO 3166-1 alfa-2, ex.: "AO". */
  mercado: string;
  /** BCP 47, ex.: "pt-AO". */
  idioma: string;
  /** ISO 4217, ex.: "AOA". */
  moeda: string;
};

export const CONTEXTO_PADRAO: Readonly<ContextoMercado> = Object.freeze({
  mercado: "AO",
  idioma: "pt-AO",
  moeda: "AOA"
});

export const MENSAGEM_CONTEXTO_NAO_SUPORTADO = "Por agora só Angola (pt-AO, Kz).";

/** Descrições usadas nos modelos de instruções e na deteção de preços. */
export type DescricaoContexto = {
  /** Nome do país, para as instruções. */
  pais: string;
  /** Variante da língua, para as instruções. */
  lingua: string;
  /** Regras de grafia e de tratamento: as mesmas para quem escreve e para quem revê. */
  regrasLingua: readonly string[];
  /** Nome da moeda por extenso. */
  nomeMoeda: string;
  /** Símbolo usado pelo público (o mesmo que o `Intl` mostra). */
  simboloMoeda: string;
  /** Formas como a moeda aparece num texto (para o Revisor encontrar valores monetários). */
  marcadoresMoeda: readonly string[];
};

const DESCRICOES: Readonly<Record<string, DescricaoContexto>> = {
  "AO|pt-AO|AOA": {
    pais: "Angola",
    lingua: "português de Angola",
    regrasLingua: [
      "Grafia: a usada em Angola, anterior ao Acordo Ortográfico de 1990. Mantém as consoantes que o Acordo retirou: \"acção\", \"objectivo\", \"directo\", \"protecção\", \"óptimo\", \"projecto\", \"actual\" (e não \"ação\", \"objetivo\", \"direto\", \"proteção\", \"ótimo\", \"projeto\", \"atual\"). Não acrescentes consoantes a palavras que nunca as tiveram.",
      "Tratamento: sempre por \"você\", expresso ou subentendido (\"o seu\", \"faça\", \"consigo\"). Nunca trates por \"tu\" (\"teu\", \"tens\", \"faz já\", \"contigo\") nem mistures as duas formas.",
      "Excepção: citações de clientes e nomes que vêm nos dados ficam tal como estão."
    ],
    nomeMoeda: "kwanza",
    simboloMoeda: "Kz",
    marcadoresMoeda: ["Kz", "AOA", "kwanzas", "kwanza", "kz"]
  }
};

function chave(c: ContextoMercado): string {
  return `${c.mercado}|${c.idioma}|${c.moeda}`;
}

export type ResultadoContexto = { ok: true; contexto: ContextoMercado } | { ok: false; motivo: string };

/** Aceita só o contexto suportado; qualquer outro devolve a mensagem da secção 5 do contrato. */
export function validarContexto(contexto: unknown): ResultadoContexto {
  if (typeof contexto !== "object" || contexto === null) {
    return { ok: false, motivo: MENSAGEM_CONTEXTO_NAO_SUPORTADO };
  }
  const c = contexto as Record<string, unknown>;
  if (typeof c.mercado !== "string" || typeof c.idioma !== "string" || typeof c.moeda !== "string") {
    return { ok: false, motivo: MENSAGEM_CONTEXTO_NAO_SUPORTADO };
  }
  const normalizado: ContextoMercado = { mercado: c.mercado, idioma: c.idioma, moeda: c.moeda };
  if (!(chave(normalizado) in DESCRICOES)) {
    return { ok: false, motivo: MENSAGEM_CONTEXTO_NAO_SUPORTADO };
  }
  return { ok: true, contexto: normalizado };
}

export class ContextoNaoSuportadoError extends Error {
  constructor() {
    super(MENSAGEM_CONTEXTO_NAO_SUPORTADO);
    this.name = "ContextoNaoSuportadoError";
  }
}

/** Descrição do contexto. Lança `ContextoNaoSuportadoError` para contextos fora do MVP. */
export function descreverContexto(contexto: ContextoMercado): DescricaoContexto {
  const d = DESCRICOES[chave(contexto)];
  if (!d) throw new ContextoNaoSuportadoError();
  return d;
}

/** Valor monetário no idioma e na moeda do contexto: `Intl.NumberFormat(idioma, moeda)`. */
export function formatarMoeda(valor: number, contexto: ContextoMercado): string {
  descreverContexto(contexto);
  if (!Number.isFinite(valor)) throw new RangeError("Valor monetário inválido.");
  return new Intl.NumberFormat(contexto.idioma, {
    style: "currency",
    currency: contexto.moeda,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2
  })
    .format(valor)
    .replace(/[\u00a0\u202f]/g, " ")
    .trim();
}
