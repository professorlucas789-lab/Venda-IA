// Revisor, camada 1 (contrato MVP-1A, D-1A-2 e T4): regras determinísticas e grátis.
// - termos de risco da Meta (`politicas-meta.ts`, mais rigoroso em suplementos);
// - palavras proibidas da marca;
// - preços: qualquer valor monetário no texto tem de ser o preço da oferta (total ou por unidade).

import { detetarTermosRisco } from "@/lib/politicas-meta";
import { descreverContexto, formatarMoeda, type ContextoMercado } from "@/lib/ia/copy/contexto";
import {
  camposDoConteudo,
  type ConteudoCopy,
  type FalhaPalavraProibida,
  type FalhaPreco,
  type FalhaTermoRisco,
  type RegrasParecer
} from "@/lib/ia/copy/esquemas";
import type { TipoProduto } from "@/types";

export type EntradaRegras = {
  conteudo: ConteudoCopy;
  tipoProduto: TipoProduto;
  /** Palavras proibidas da marca (vazio se não houver marca). */
  palavrasProibidas: readonly string[];
  /** Preço total da oferta, na moeda do contexto. */
  precoOferta: number;
  quantidade: number;
  contexto: ContextoMercado;
};

/** Texto de um campo, com o nome usado nos avisos. */
export type CampoTexto = { campo: string; texto: string };

/** Minúsculas e sem acentos, para comparar palavras. */
export function normalizar(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function escaparRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function verificarTermosRisco(conteudo: ConteudoCopy, tipo: TipoProduto): FalhaTermoRisco[] {
  return termosRiscoNosCampos(camposDoConteudo(conteudo), tipo);
}

export function termosRiscoNosCampos(campos: readonly CampoTexto[], tipo: TipoProduto): FalhaTermoRisco[] {
  return campos.flatMap(({ campo, texto }) =>
    detetarTermosRisco(texto, tipo).map((t) => ({ campo, encontrado: t.encontrado, motivo: t.motivo }))
  );
}

/** Palavra (ou expressão) inteira, sem distinguir maiúsculas nem acentos. */
export function verificarPalavrasProibidas(
  conteudo: ConteudoCopy,
  palavras: readonly string[]
): FalhaPalavraProibida[] {
  return palavrasProibidasNosCampos(camposDoConteudo(conteudo), palavras);
}

export function palavrasProibidasNosCampos(
  campos: readonly CampoTexto[],
  palavras: readonly string[]
): FalhaPalavraProibida[] {
  const limpas = [...new Set(palavras.map((p) => p.trim()).filter(Boolean))];
  if (limpas.length === 0) return [];
  const regras = limpas.map((palavra) => ({
    palavra,
    padrao: new RegExp(`(?<![\\p{L}\\p{N}])${escaparRegex(normalizar(palavra))}(?![\\p{L}\\p{N}])`, "u")
  }));
  const falhas: FalhaPalavraProibida[] = [];
  for (const { campo, texto } of campos) {
    const t = normalizar(texto);
    for (const r of regras) {
      if (r.padrao.test(t)) falhas.push({ campo, palavra: r.palavra });
    }
  }
  return falhas;
}

// Número com milhares separados por espaço, ponto ou espaço fino ("12 500", "12.500") ou sem
// separador ("12500"), com casas decimais opcionais depois de vírgula ("12 500,00").
export const NUMERO = String.raw`\d{1,3}(?:[ .\u00a0\u202f]\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?`;

export function lerNumero(s: string): number {
  const [inteiro, decimal] = s.split(",");
  const n = Number(inteiro.replace(/[ .\u00a0\u202f]/g, ""));
  return decimal ? n + Number(decimal) / 10 ** decimal.length : n;
}

/** Valores monetários do texto, com o trecho encontrado. */
export function extrairValoresMonetarios(
  texto: string,
  contexto: ContextoMercado
): Array<{ trecho: string; valor: number }> {
  const marcadores = [...descreverContexto(contexto).marcadoresMoeda]
    .sort((a, b) => b.length - a.length)
    .map(escaparRegex)
    .join("|");
  const fronteira = String.raw`(?![\p{L}\p{N}])`;
  const inicio = String.raw`(?<![\p{L}\p{N}])`;
  const depois = new RegExp(`(${NUMERO})\\s?(?:${marcadores})${fronteira}`, "giu");
  const antes = new RegExp(`${inicio}(?:${marcadores})\\s?(${NUMERO})`, "giu");

  const encontrados = new Map<number, { trecho: string; valor: number }>();
  for (const padrao of [depois, antes]) {
    for (const m of texto.matchAll(padrao)) {
      if (!encontrados.has(m.index)) encontrados.set(m.index, { trecho: m[0], valor: lerNumero(m[1]) });
    }
  }
  return [...encontrados.entries()].sort((a, b) => a[0] - b[0]).map(([, v]) => v);
}

/** Preços aceites no texto: o total da oferta e o preço por unidade (exato e arredondado). */
export function precosPermitidos(precoOferta: number, quantidade: number): number[] {
  const total = Math.round(precoOferta * 100) / 100;
  if (quantidade <= 1) return [total];
  const unidade = precoOferta / quantidade;
  return [...new Set([total, Math.round(unidade * 100) / 100, Math.round(unidade)])];
}

export function verificarPrecos(entrada: EntradaRegras): FalhaPreco[] {
  const permitidos = precosPermitidos(entrada.precoOferta, entrada.quantidade);
  const esperado = permitidos
    .filter((v, i, todos) => todos.findIndex((x) => formatarMoeda(x, entrada.contexto) === formatarMoeda(v, entrada.contexto)) === i)
    .map((v) => formatarMoeda(v, entrada.contexto))
    .join(" ou ");
  const falhas: FalhaPreco[] = [];
  for (const { campo, texto } of camposDoConteudo(entrada.conteudo)) {
    for (const { trecho, valor } of extrairValoresMonetarios(texto, entrada.contexto)) {
      if (!permitidos.some((p) => Math.abs(p - valor) < 0.005)) {
        falhas.push({ campo, encontrado: trecho, esperado });
      }
    }
  }
  return falhas;
}

/** Camada 1 completa. Sem falhas, a camada 2 (IA) decide; com falhas, o texto já está reprovado. */
export function aplicarRegras(entrada: EntradaRegras): RegrasParecer {
  return {
    termosRisco: verificarTermosRisco(entrada.conteudo, entrada.tipoProduto),
    palavrasProibidasMarca: verificarPalavrasProibidas(entrada.conteudo, entrada.palavrasProibidas),
    precosDivergentes: verificarPrecos(entrada)
  };
}

export function totalFalhas(regras: RegrasParecer): number {
  return regras.termosRisco.length + regras.palavrasProibidasMarca.length + regras.precosDivergentes.length;
}
