"use client";

import { useSyncExternalStore } from "react";
import { CHAVE_ARMAZENAMENTO, criarExportacao, lerProdutos, mesclarProdutos } from "@/lib/armazenamento";
import type { DadosProduto } from "@/lib/validacao";
import type { EstadoProduto, Produto } from "@/types";

export type EstadoArmazenamento =
  | { estado: "carregando" }
  | { estado: "pronto"; produtos: Produto[]; invalidos: number }
  | { estado: "erro"; mensagem: string; conteudoBruto: string };

const CARREGANDO: EstadoArmazenamento = { estado: "carregando" };
const VAZIO: EstadoArmazenamento = { estado: "pronto", produtos: [], invalidos: 0 };

const ouvintes = new Set<() => void>();
let ultimoBruto: string | null | undefined;
let ultimoEstado: EstadoArmazenamento = CARREGANDO;

function lerBruto(): string | null {
  try {
    return window.localStorage.getItem(CHAVE_ARMAZENAMENTO);
  } catch {
    // Navegador com armazenamento bloqueado (modo privado restrito, definições de cookies).
    return "__bloqueado__";
  }
}

function obterEstado(): EstadoArmazenamento {
  const bruto = lerBruto();
  if (bruto === ultimoBruto) return ultimoEstado;
  ultimoBruto = bruto;

  if (bruto === null) {
    ultimoEstado = VAZIO;
  } else if (bruto === "__bloqueado__") {
    ultimoEstado = {
      estado: "erro",
      mensagem: "O navegador está a bloquear o armazenamento local. Desative o modo privado ou permita dados de sites.",
      conteudoBruto: ""
    };
  } else {
    try {
      const { produtos, invalidos } = lerProdutos(bruto);
      ultimoEstado = { estado: "pronto", produtos, invalidos: invalidos.length };
    } catch (erro) {
      ultimoEstado = {
        estado: "erro",
        mensagem: `Os dados guardados estão danificados: ${(erro as Error).message}`,
        conteudoBruto: bruto
      };
    }
  }
  return ultimoEstado;
}

function subscrever(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  // Mantém vários separadores sincronizados.
  const aoMudarNoutroSeparador = (evento: StorageEvent) => {
    if (evento.key === CHAVE_ARMAZENAMENTO || evento.key === null) ouvinte();
  };
  window.addEventListener("storage", aoMudarNoutroSeparador);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("storage", aoMudarNoutroSeparador);
  };
}

function notificar() {
  ouvintes.forEach((ouvinte) => ouvinte());
}

/** Hook principal: devolve o estado dos produtos guardados no navegador. */
export function useProdutos(): EstadoArmazenamento {
  return useSyncExternalStore(subscrever, obterEstado, () => CARREGANDO);
}

function produtosAtuais(): Produto[] {
  const atual = obterEstado();
  if (atual.estado !== "pronto") {
    // Nunca escrever por cima de dados danificados: o utilizador decide primeiro o que fazer com eles.
    throw new Error("Os dados guardados não estão disponíveis. Resolva o aviso no topo da página antes de continuar.");
  }
  return atual.produtos;
}

function guardar(produtos: Produto[]) {
  try {
    window.localStorage.setItem(CHAVE_ARMAZENAMENTO, JSON.stringify(criarExportacao(produtos)));
  } catch {
    throw new Error("Não foi possível guardar. O armazenamento do navegador pode estar cheio ou bloqueado.");
  }
  notificar();
}

/** crypto.randomUUID só existe em https ou localhost; em http numa rede local usa-se uma alternativa. */
function novoId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function criarProduto(dados: DadosProduto): Produto {
  const agora = new Date().toISOString();
  const produto: Produto = { id: novoId(), ...dados, criadoEm: agora, atualizadoEm: agora };
  guardar([...produtosAtuais(), produto]);
  return produto;
}

export function atualizarProduto(id: string, dados: DadosProduto): void {
  const produtos = produtosAtuais();
  const existente = produtos.find((p) => p.id === id);
  if (!existente) throw new Error("Produto não encontrado. Pode ter sido apagado noutro separador.");
  const atualizado: Produto = { id, ...dados, criadoEm: existente.criadoEm, atualizadoEm: new Date().toISOString() };
  guardar(produtos.map((p) => (p.id === id ? atualizado : p)));
}

export function mudarEstado(id: string, estado: EstadoProduto): void {
  const agora = new Date().toISOString();
  guardar(produtosAtuais().map((p) => (p.id === id ? { ...p, estado, atualizadoEm: agora } : p)));
}

export function apagarProduto(id: string): void {
  guardar(produtosAtuais().filter((p) => p.id !== id));
}

export type ResumoImportacao = { novos: number; atualizados: number; ignorados: number; invalidos: number };

/** Lê o texto de um ficheiro exportado e junta-o aos produtos atuais. */
export function importarProdutos(textoJson: string): ResumoImportacao {
  const { produtos, invalidos } = lerProdutos(textoJson);
  const resultado = mesclarProdutos(produtosAtuais(), produtos);
  guardar(resultado.produtos);
  return {
    novos: resultado.novos,
    atualizados: resultado.atualizados,
    ignorados: resultado.ignorados,
    invalidos: invalidos.length
  };
}

/** Recupera de dados danificados: apaga o que está guardado (depois de o utilizador descarregar uma cópia). */
export function limparDadosDanificados(): void {
  try {
    window.localStorage.removeItem(CHAVE_ARMAZENAMENTO);
  } catch {
    // Se o armazenamento estiver bloqueado, não há nada a limpar.
  }
  notificar();
}

/** Descarrega um ficheiro no navegador. */
export function descarregarFicheiro(nome: string, conteudo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "application/json" }));
  const ligacao = document.createElement("a");
  ligacao.href = url;
  ligacao.download = nome;
  document.body.appendChild(ligacao);
  ligacao.click();
  ligacao.remove();
  // Alguns navegadores (Firefox, Safari) cancelam o download se o URL for revogado de imediato.
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}
