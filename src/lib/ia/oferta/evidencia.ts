// O que conta como prova nos dados do produto (MVP-1C1-R01). Funções puras, sem IA.
//
// Quatro categorias:
// - facto confirmado: frase positiva do nome, nicho, promessa ou provas;
// - proibição: frase negada ("Não prometer garantia"), pendente ("por confirmar") ou o campo
//   das restrições inteiro. Nunca apoia nada;
// - sugestão comercial: as `sugestoes` da IA. Nunca apoiam nada;
// - afirmação sem evidência: o que a proposta diz e nenhum facto apoia → aviso.
//
// Em caso de dúvida perde-se o facto: um aviso a mais é preferível a um silêncio errado.

import { lerNumero, normalizar, NUMERO } from "@/lib/ia/copy/revisor-regras";
import type { Produto } from "@/types";

// ---------------------------------------------------------------------------
// Factos e proibições
// ---------------------------------------------------------------------------

// "não só", "ou não paga" e "se não gostar, …" não são proibições.
const NEGACAO =
  /(?<!\bse (?:\w+ ){0,3})\bnao\b(?!\s+(?:so|apenas|paga|pague|pagam)\b)|\bnao\b(?=\s+(?:prometer|dizer|anunciar|oferecer|incluid|disponivel))|\b(?:nunca|jamais|nem|nenhum[as]?|sem|evit(?:ar|e)|proibid[oa]s?|proibir|interdit[oa]s?|nada de|faltam?|recusa[mr]?|talvez|(?:por|a) (?:confirmar|provar|testar|verificar))\b/;

function factosDaParte(parte: string): string[] {
  const m = NEGACAO.exec(parte);
  if (!m) return [parte];
  const antes = parte.slice(0, m.index);
  // "8 horas e não gasta" / "Garantia de 30 dias, não cobre" / "iluminado sem gastar": o que está
  // antes continua a ser facto. "Garantia não incluída": não é.
  const separado = m[0] === "sem" || /(?:,|\be)\s*$/.test(antes);
  const factos = [separado ? antes : antes.slice(0, Math.max(0, antes.lastIndexOf(",")))];
  if (m[0] === "sem") {
    // "sem fios, com garantia de 1 ano": a negação acaba no "com".
    const depois = parte.slice(m.index + m[0].length);
    const fim = /,\s*(?=com\b)/.exec(depois);
    if (fim) factos.push(...factosDaParte(depois.slice(fim.index + fim[0].length)));
  }
  return factos;
}

/** Frases positivas de um texto, normalizadas (minúsculas, sem acentos). */
export function extrairFactos(texto: string): string[] {
  const factos: string[] = [];
  let listaNegada = false;
  for (const linha of normalizar(texto).split("\n")) {
    // "Não prometer:" nega as linhas seguintes, até uma linha vazia ou outro título.
    if (/:\s*$/.test(linha)) listaNegada = NEGACAO.test(linha);
    else if (!linha.trim()) listaNegada = false;
    if (listaNegada) continue;
    for (const frase of linha.split(/(?<=[?])|[;!]|\.(?![\dºª])/)) {
      if (frase.trim().endsWith("?")) continue; // uma pergunta não confirma nada
      for (const parte of frase.split(/\b(?:mas|porem|contudo|todavia)\b/)) factos.push(...factosDaParte(parte));
    }
  }
  return factos.map((f) => f.trim()).filter(Boolean);
}

// ---------------------------------------------------------------------------
// Números com unidade e sentido
// ---------------------------------------------------------------------------

type Sentido = "entrega" | "garantia" | "historial" | "duracao" | "publico";

export type NumeroComSentido = {
  /** Número com a unidade, como aparece no texto normalizado. */
  trecho: string;
  valor: number;
  /** "Milhares", "dezenas": ordem de grandeza, não um valor. */
  vago: boolean;
  emAlgarismos: boolean;
  unidade: string | null;
  /** Até 3 palavras a seguir, no singular. */
  palavras: string[];
  anterior: string | null;
  sentido: Sentido | null;
};

const VALORES: Readonly<Record<string, number>> = {
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, catorze: 14, quatorze: 14, quinze: 15, dezasseis: 16, dezesseis: 16, dezassete: 17, dezessete: 17,
  dezoito: 18, dezanove: 19, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60,
  setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300,
  trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600,
  seiscentas: 600, setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900
};
const ESCALAS: Readonly<Record<string, number>> = { mil: 1000, milhao: 1e6, milhoes: 1e6 };
const COLETIVOS: Readonly<Record<string, number>> = {
  dezena: 10, dezenas: 10, duzia: 12, duzias: 12, centena: 100, centenas: 100, milhar: 1000, milhares: 1000
};

const UNIDADES = new Map<string, string>(
  Object.entries({
    hora: "h horas", minuto: "min minutos", segundo: "seg segundos", dia: "dias", semana: "semanas", mes: "meses",
    ano: "anos", metro: "m metros", centimetro: "cm centimetros", milimetro: "mm milimetros", quilometro: "km quilometros",
    grama: "g gramas", quilo: "kg quilos quilograma quilogramas", litro: "l litros", mililitro: "ml mililitros",
    watt: "w watts", volt: "v volts", mah: "", lumen: "lm lumens", "%": "", vez: "x vezes"
  }).flatMap(([nome, outros]) => [nome, ...outros.split(" ").filter(Boolean)].map((p): [string, string] => [p, nome]))
);

const LIGACOES = new Set(["de", "do", "da", "dos", "das", "mais"]);
const PARAGENS = new Set([
  "a", "o", "as", "os", "e", "ou", "ate", "em", "no", "na", "nos", "nas", "por", "para", "com", "sem", "que", "se", "ja", "ao", "um", "uma"
]);

const SENTIDOS: ReadonlyArray<[Sentido, RegExp]> = [
  ["entrega", /\b(?:entreg\p{L}*|cheg\p{L}*(?!\s+de\b)|receb\p{L}*)/gu],
  ["garantia", /\b(?:garant\p{L}*|devol\p{L}*|troca\p{L}*|reembols\p{L}*)/gu],
  ["historial", /\b(?:experiencia|mercado|desde)\b/gu],
  ["duracao", /\b(?:dur[ae]\p{L}*|autonomia|acend\p{L}*|funciona\p{L}*|ilumina\p{L}*|bateria|carga)/gu]
];

function sentidoMaisProximo(oracao: string, posicao: number): Sentido | null {
  let melhor: { sentido: Sentido; distancia: number } | null = null;
  for (const [sentido, padrao] of SENTIDOS) {
    for (const m of oracao.matchAll(padrao)) {
      const distancia = Math.abs(m.index - posicao);
      if (!melhor || distancia < melhor.distancia) melhor = { sentido, distancia };
    }
  }
  return melhor?.sentido ?? null;
}

function singular(p: string): string {
  return p.replace(/oes$/, "ao").replace(/([rz])es$/, "$1").replace(/s$/, "");
}

type Palavra = { t: string; i: number; f: number };

/** Lê um número que começa em `k`. `fim` é o índice da palavra a seguir. */
function lerQuantidade(ps: readonly Palavra[], k: number, artigos: boolean): { valor: number; vago: boolean; fim: number } | null {
  const t = (n: number) => ps[n]?.t ?? "";
  let fim = k;
  let valor: number;
  if (/^\d/.test(t(k))) {
    valor = lerNumero(t(k));
    fim = k + 1;
  } else if (t(k) in VALORES) {
    if (t(k) === "cento" && t(k - 1) === "por") return null;
    valor = 0;
    let anterior = Infinity;
    // "duzentos e vinte e cinco": cada parcela é menor do que a anterior.
    for (let n = k; ; n += 2) {
      const v = VALORES[t(n)] ?? (n > k && /^uma?$/.test(t(n)) ? 1 : undefined);
      const cabe = v !== undefined && (n === k || (anterior >= 100 ? v < 100 : anterior >= 20 && v < 10));
      if (!cabe) break;
      valor += v;
      anterior = v;
      fim = n + 1;
      if (t(n + 1) !== "e") break;
    }
  } else if (t(k) in ESCALAS) {
    // "mil clientes" é um valor; "milhões de clientes" é uma ordem de grandeza.
    if (t(k) !== "mil") return { valor: ESCALAS[t(k)], vago: true, fim: k + 1 };
    valor = 1;
  } else if (t(k) in COLETIVOS) {
    return { valor: COLETIVOS[t(k)], vago: t(k).endsWith("s"), fim: k + 1 };
  } else if (/^(?:uma?|meia)$/.test(t(k)) && (t(k + 1) in COLETIVOS || t(k + 1) in ESCALAS)) {
    valor = t(k) === "meia" ? 0.5 : 1;
    fim = k + 1;
  } else if (/^uma?$/.test(t(k)) && UNIDADES.has(t(k + 1)) && (artigos || /^(?:dur|garant)/.test(t(k - 1) === "de" ? t(k - 2) : t(k - 1)))) {
    // "Dura um ano", "garantia de um ano". Nos outros casos "um" é quase sempre artigo ("um dia").
    return { valor: 1, vago: false, fim: k + 1 };
  } else {
    return null;
  }

  if (t(fim) in COLETIVOS) return { valor: valor * COLETIVOS[t(fim)], vago: false, fim: fim + 1 };
  if (t(fim) in ESCALAS) {
    const escala = ESCALAS[t(fim)];
    valor *= escala;
    fim += 1;
    // "mil e quinhentos", "dois mil trezentos"
    const inicio = t(fim) === "e" ? fim + 1 : fim;
    if (t(inicio) in VALORES) {
      const resto = lerQuantidade(ps, inicio, false);
      if (resto && !resto.vago && resto.valor < escala) return { valor: valor + resto.valor, vago: false, fim: resto.fim };
    }
  }
  return { valor, vago: false, fim };
}

/** Números de um texto com a unidade e o sentido. `artigos`: "um ano" conta como 1 ano. */
export function analisarNumeros(texto: string, artigos = false): NumeroComSentido[] {
  return normalizar(texto)
    .split(/[\n;!?:()]|[.,](?!\d)/)
    .flatMap((oracao) => {
      const ps: Palavra[] = [...oracao.matchAll(new RegExp(`${NUMERO}|\\p{L}+|%`, "gu"))].map((m) => ({
        t: m[0],
        i: m.index,
        f: m.index + m[0].length
      }));
      const lidos: Array<{ inicio: number; fim: number; n: NumeroComSentido }> = [];
      for (let k = 0; k < ps.length; ) {
        const q = lerQuantidade(ps, k, artigos);
        if (!q) {
          k += 1;
          continue;
        }
        let j = q.fim;
        while (LIGACOES.has(ps[j]?.t)) j += 1;
        const porCento = ps[j]?.t === "por" && ps[j + 1]?.t === "cento";
        const unidade = porCento ? "%" : (UNIDADES.get(ps[j]?.t) ?? null);
        const palavras: string[] = [];
        for (let p = j; p < ps.length && palavras.length < 3; p += 1) {
          if (LIGACOES.has(ps[p].t)) continue;
          if (PARAGENS.has(ps[p].t) || /^\d/.test(ps[p].t)) break;
          palavras.push(singular(ps[p].t));
        }
        const ultima = porCento ? j + 1 : unidade || palavras.length > 0 ? j : q.fim - 1;
        const antes = ps[k - 1]?.t;
        lidos.push({
          inicio: k,
          fim: q.fim,
          n: {
            trecho: oracao.slice(ps[k].i, ps[ultima].f),
            valor: q.valor,
            vago: q.vago,
            emAlgarismos: /^\d/.test(ps[k].t),
            unidade,
            palavras,
            anterior: antes && !LIGACOES.has(antes) && !PARAGENS.has(antes) ? singular(antes) : null,
            sentido: sentidoMaisProximo(oracao, ps[k].i)
          }
        });
        k = q.fim;
      }
      // "7 a 10 dias", "7-10 dias": o primeiro número tem a unidade do segundo.
      for (let x = lidos.length - 2; x >= 0; x -= 1) {
        const [a, b] = [lidos[x], lidos[x + 1]];
        const ligado = b.inicio === a.fim || (b.inicio === a.fim + 1 && /^(?:a|e|ou|ate)$/.test(ps[a.fim].t));
        if (ligado && !a.n.unidade && a.n.palavras.length === 0) Object.assign(a.n, { unidade: b.n.unidade, palavras: b.n.palavras });
      }
      return lidos.map((l) => l.n);
    });
}

/** Um compromisso ou um historial só se apoia num número com esse mesmo sentido. */
const SENTIDOS_EXIGENTES: ReadonlySet<Sentido | null> = new Set<Sentido | null>(["entrega", "garantia", "historial"]);

function mesmaCoisa(a: NumeroComSentido, b: NumeroComSentido): boolean {
  if (a.unidade || b.unidade) return a.unidade === b.unidade;
  const [pa, pb] = [a.palavras, b.palavras];
  if (pa.length > 0 && pb.length > 0) return pb.includes(pa[0]) || pa.includes(pb[0]);
  if (pa.length === 0 && pb.length === 0) return true;
  return a.anterior !== null && a.anterior === b.anterior; // "Modelo 500 Pro" / "Modelo 500"
}

function apoia(facto: NumeroComSentido, n: NumeroComSentido): boolean {
  const valor = n.vago
    ? facto.vago
      ? facto.valor === n.valor
      : facto.valor >= 2 * n.valor // "milhares" apoia-se em 2 500
    : !facto.vago && facto.valor === n.valor;
  if (!valor || !mesmaCoisa(facto, n)) return false;
  if (facto.sentido === n.sentido) return true;
  if (SENTIDOS_EXIGENTES.has(n.sentido)) return false;
  return facto.sentido === null || n.sentido === null;
}

// ---------------------------------------------------------------------------
// Evidência do produto
// ---------------------------------------------------------------------------

export type Evidencia = {
  /** Factos do nome, nicho, promessa e provas. */
  factos: string[];
  /** Só do campo das provas: única evidência de testes, recomendações e lideranças. */
  provas: string[];
  apoiaNumero(n: NumeroComSentido): boolean;
};

export function evidenciaDoProduto(p: Pick<Produto, "nome" | "nicho" | "promessaPrincipal" | "publicoAlvo" | "provas">): Evidencia {
  const provas = extrairFactos(p.provas ?? "");
  const factos = [...[p.nome, p.nicho, p.promessaPrincipal].flatMap(extrairFactos), ...provas];
  const numeros = [
    ...factos.flatMap((f) => analisarNumeros(f, true)),
    // O público só confirma números sobre o público ("dos 30 aos 45 anos"), nunca uma duração.
    ...extrairFactos(p.publicoAlvo)
      .flatMap((f) => analisarNumeros(f, true))
      .map((n) => ({ ...n, sentido: "publico" as const }))
  ];
  return { factos, provas, apoiaNumero: (n) => numeros.some((f) => apoia(f, n)) };
}
