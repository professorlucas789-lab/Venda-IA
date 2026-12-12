import type { TipoProduto } from "@/types";

/**
 * Deteção simples de termos que costumam levar à reprovação de anúncios na Meta
 * (saúde, perda de peso, atributos pessoais, promessas de dinheiro).
 * Não substitui a revisão da Meta: serve para apanhar os erros mais comuns antes de publicar.
 */

export type TermoRisco = {
  /** Texto encontrado, tal como está no anúncio. */
  encontrado: string;
  motivo: string;
};

type Regra = { padrao: RegExp; motivo: string; soSuplemento?: boolean };

const REGRAS: Regra[] = [
  { padrao: /\bcura(r|s|do|da|m)?\b|\bcurativ[oa]s?\b/u, motivo: "Promessa de cura: proibido em anúncios de saúde." },
  { padrao: /\bmilagr(e|es|oso|osa|osos|osas)\b/u, motivo: "Promessa milagrosa: a Meta reprova resultados irrealistas." },
  { padrao: /\b(resultados?|efeitos?)\s+garantid[oa]s?\b|\bgarantid[oa]s?\s+(resultados?|efeitos?)\b/u, motivo: "Resultado garantido: promessa que a Meta considera enganosa." },
  { padrao: /\b100\s*%\s*(garantid[oa]|eficaz|efetiv[oa]|seguro)\b/u, motivo: "Eficácia de 100%: promessa irrealista." },
  { padrao: /\b(perd\p{L}*|perc\p{L}*|emagre\p{L}*|elimin\p{L}*|queim\p{L}*)\s+(\p{L}+\s+){0,2}\d+\s*(kg|quilos?|kilos?)\b/u, motivo: "Perda de peso com número: a Meta proíbe prometer quilos." },
  { padrao: /\b\d+\s*(kg|quilos?|kilos?)\s+em\s+\d+\s*(dias?|semanas?)\b/u, motivo: "Peso com prazo: promessa proibida." },
  { padrao: /\bantes\s+e\s+depois\b/u, motivo: "Imagens/textos de antes e depois são restritos em saúde e beleza." },
  { padrao: /\bsem\s+efeitos?\s+(colaterais|secund[aá]rios)\b/u, motivo: "Alegação de saúde não comprovada." },
  { padrao: /\b(diabetes|hipertens\p{L}*|tens[aã]o\s+alta|cancro|c[aâ]ncer|colesterol|artrite|impot[eê]ncia)\b/u, motivo: "Doença mencionada: anúncios de saúde que tratam doenças são reprovados." },
  {
    padrao: /\b(voc[eê]|tu)\s+(é|e|est[aá]|tens?|sofres?|sofre)\s+(gord|obes|calv|diab[eé]tic|careca|velh|feio|feia|deprimid)\p{L}*/u,
    motivo: "Atributo pessoal: a Meta proíbe afirmar ou insinuar características da pessoa (peso, saúde, aparência)."
  },
  { padrao: /\b(ganh[ea]r?|fa[cç]a|fazer)\s+dinheiro\s+(r[aá]pido|f[aá]cil)\b|\brenda\s+garantida\b|\bfique\s+rico\b/u, motivo: "Promessa de dinheiro fácil: reprovada como esquema de enriquecimento." },
  { padrao: /\bqueima\s+gordura\b|\bdetox\b|\bdesintox\p{L}*/u, motivo: "Termo de emagrecimento/desintoxicação: muito vigiado em suplementos.", soSuplemento: true },
  { padrao: /\bmedicamento\b|\brem[eé]dio\b|\btratamento\b/u, motivo: "Suplemento apresentado como medicamento ou tratamento.", soSuplemento: true },
  { padrao: /\b(100\s*%\s*)?natural,?\s+(logo|por isso)\s+(seguro|sem riscos?)\b/u, motivo: "\"Natural, logo seguro\": alegação de segurança não comprovada.", soSuplemento: true }
];

/** Procura termos de risco. Suplementos são verificados com regras adicionais. */
export function detetarTermosRisco(texto: string, tipo: TipoProduto): TermoRisco[] {
  const minusculas = texto.toLowerCase();
  const encontrados: TermoRisco[] = [];
  const vistos = new Set<string>();
  for (const regra of REGRAS) {
    if (regra.soSuplemento && tipo !== "suplemento") continue;
    const global = new RegExp(regra.padrao.source, "gu");
    for (const correspondencia of minusculas.matchAll(global)) {
      const encontrado = texto.slice(correspondencia.index, correspondencia.index + correspondencia[0].length);
      const chave = `${regra.motivo}|${encontrado.toLowerCase()}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      encontrados.push({ encontrado, motivo: regra.motivo });
    }
  }
  return encontrados;
}
