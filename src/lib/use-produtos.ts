"use client";

import { useSyncExternalStore } from "react";
import { CHAVE_ARMAZENAMENTO, lerProdutos, mesclarProdutos } from "@/lib/armazenamento";
import { clienteSupabase } from "@/lib/supabase/cliente";
import { COLUNAS_PRODUTO, linhaParaProduto, mensagemDeErro, produtoParaLinha, type LinhaProduto } from "@/lib/supabase/mapeamento";
import type { DadosProduto } from "@/lib/validacao";
import type { EstadoProduto, Produto } from "@/types";

export type EstadoArmazenamento =
  | { estado: "carregando" }
  | { estado: "pronto"; produtos: Produto[]; invalidos: number }
  | { estado: "erro"; mensagem: string };

const CARREGANDO: EstadoArmazenamento = { estado: "carregando" };
/** Ao voltar à janela, os dados são recarregados se tiverem mais de 30 s (sincroniza PC e telemóvel). */
const VALIDADE_MS = 30_000;
/** Máximo de linhas por pedido na importação/migração. */
const TAMANHO_LOTE = 200;

const ouvintes = new Set<() => void>();
let estadoAtual: EstadoArmazenamento = CARREGANDO;
let pedidoEmCurso: Promise<void> | null = null;
let carregadoEm = 0;

function definirEstado(novo: EstadoArmazenamento) {
  estadoAtual = novo;
  ouvintes.forEach((ouvinte) => ouvinte());
}

/** Lança o erro da operação com uma mensagem clara em português. */
function falhar(erro: unknown): never {
  throw new Error(mensagemDeErro(erro));
}

/** Lê todos os produtos do utilizador. O RLS garante que só vêm os dele. */
export function recarregarProdutos(): Promise<void> {
  if (pedidoEmCurso) return pedidoEmCurso;
  pedidoEmCurso = (async () => {
    try {
      const { data, error } = await clienteSupabase()
        .from("produtos")
        .select(COLUNAS_PRODUTO)
        .order("criado_em", { ascending: false })
        .returns<LinhaProduto[]>();
      if (error) throw error;

      const produtos: Produto[] = [];
      let invalidos = 0;
      for (const linha of data ?? []) {
        const resultado = linhaParaProduto(linha);
        if (resultado.ok) produtos.push(resultado.valor);
        else invalidos++;
      }
      carregadoEm = Date.now();
      definirEstado({ estado: "pronto", produtos, invalidos });
    } catch (erro) {
      // Se já havia dados, mantêm-se (melhor dados de há minutos do que um ecrã vazio sem rede).
      if (estadoAtual.estado !== "pronto") definirEstado({ estado: "erro", mensagem: mensagemDeErro(erro) });
    } finally {
      pedidoEmCurso = null;
    }
  })();
  return pedidoEmCurso;
}

function subscrever(ouvinte: () => void): () => void {
  ouvintes.add(ouvinte);
  if (estadoAtual.estado !== "pronto") void recarregarProdutos();

  const aoVoltarAJanela = () => {
    if (Date.now() - carregadoEm > VALIDADE_MS) void recarregarProdutos();
  };
  window.addEventListener("focus", aoVoltarAJanela);
  return () => {
    ouvintes.delete(ouvinte);
    window.removeEventListener("focus", aoVoltarAJanela);
  };
}

/** Hook principal: estado dos produtos do utilizador. */
export function useProdutos(): EstadoArmazenamento {
  return useSyncExternalStore(subscrever, () => estadoAtual, () => CARREGANDO);
}

function produtosEmCache(): Produto[] {
  return estadoAtual.estado === "pronto" ? estadoAtual.produtos : [];
}

/** Atualiza a cache local depois de uma gravação confirmada pela base. */
function atualizarCache(transformar: (produtos: Produto[]) => Produto[]) {
  if (estadoAtual.estado === "pronto") {
    definirEstado({ ...estadoAtual, produtos: transformar(estadoAtual.produtos) });
  }
}

function converter(linha: LinhaProduto): Produto {
  const resultado = linhaParaProduto(linha);
  if (!resultado.ok) throw new Error("A base devolveu um produto inválido. Recarregue a página.");
  return resultado.valor;
}

/** crypto.randomUUID só existe em https ou localhost; em http numa rede local usa-se uma alternativa. */
function novoId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function criarProduto(dados: DadosProduto): Promise<Produto> {
  const agora = new Date().toISOString();
  const produto: Produto = { id: novoId(), ...dados, criadoEm: agora, atualizadoEm: agora };
  const { data, error } = await clienteSupabase()
    .from("produtos")
    .insert(produtoParaLinha(produto))
    .select(COLUNAS_PRODUTO)
    .single<LinhaProduto>();
  if (error) falhar(error);
  const criado = converter(data);
  atualizarCache((produtos) => [criado, ...produtos]);
  return criado;
}

export async function atualizarProduto(id: string, dados: DadosProduto): Promise<void> {
  const existente = produtosEmCache().find((p) => p.id === id);
  const produto: Produto = {
    id,
    ...dados,
    criadoEm: existente?.criadoEm ?? new Date().toISOString(),
    atualizadoEm: new Date().toISOString()
  };
  // id e criado_em não se alteram numa edição.
  const alteracoes: Partial<LinhaProduto> = produtoParaLinha(produto);
  delete alteracoes.id;
  delete alteracoes.criado_em;
  const { data, error } = await clienteSupabase()
    .from("produtos")
    .update(alteracoes)
    .eq("id", id)
    .select(COLUNAS_PRODUTO)
    .maybeSingle<LinhaProduto>();
  if (error) falhar(error);
  if (!data) throw new Error("Produto não encontrado. Pode ter sido apagado noutro dispositivo.");
  const atualizado = converter(data);
  atualizarCache((produtos) => produtos.map((p) => (p.id === id ? atualizado : p)));
}

export async function mudarEstado(id: string, estado: EstadoProduto): Promise<void> {
  const atualizadoEm = new Date().toISOString();
  const { error } = await clienteSupabase()
    .from("produtos")
    .update({ estado, atualizado_em: atualizadoEm })
    .eq("id", id);
  if (error) falhar(error);
  atualizarCache((produtos) => produtos.map((p) => (p.id === id ? { ...p, estado, atualizadoEm } : p)));
}

export async function apagarProduto(id: string): Promise<void> {
  const { error } = await clienteSupabase().from("produtos").delete().eq("id", id);
  if (error) falhar(error);
  atualizarCache((produtos) => produtos.filter((p) => p.id !== id));
}

export type ResumoImportacao = { novos: number; atualizados: number; ignorados: number; invalidos: number };

/**
 * Grava na base os produtos que são novos ou mais recentes do que os existentes.
 * Repetir a mesma importação não duplica nada (o id é a chave).
 */
async function sincronizar(produtos: Produto[]): Promise<Omit<ResumoImportacao, "invalidos">> {
  if (estadoAtual.estado !== "pronto") await recarregarProdutos();
  if (estadoAtual.estado !== "pronto") throw new Error("Não foi possível ler os produtos da nuvem. Tente outra vez.");

  const { alterados, novos, atualizados, ignorados } = mesclarProdutos(estadoAtual.produtos, produtos);
  for (let i = 0; i < alterados.length; i += TAMANHO_LOTE) {
    const lote = alterados.slice(i, i + TAMANHO_LOTE).map(produtoParaLinha);
    const { error } = await clienteSupabase().from("produtos").upsert(lote, { onConflict: "id" });
    if (error) {
      await recarregarProdutos();
      falhar(error);
    }
  }
  await recarregarProdutos();
  return { novos, atualizados, ignorados };
}

/** Importa um ficheiro JSON exportado (do VendaFlow local ou da nuvem). */
export async function importarProdutos(textoJson: string): Promise<ResumoImportacao> {
  const { produtos, invalidos } = lerProdutos(textoJson);
  return { ...(await sincronizar(produtos)), invalidos: invalidos.length };
}

// ——— Migração dos dados guardados no navegador (Bloco 3) ———

export type DadosLocais = { produtos: Produto[]; invalidos: number } | null;

/** Lê os produtos que ficaram no localStorage deste navegador. null se não houver nada. */
export function lerProdutosLocais(): DadosLocais {
  try {
    const bruto = window.localStorage.getItem(CHAVE_ARMAZENAMENTO);
    if (!bruto) return null;
    const { produtos, invalidos } = lerProdutos(bruto);
    return produtos.length > 0 ? { produtos, invalidos: invalidos.length } : null;
  } catch {
    return null;
  }
}

export async function migrarProdutosLocais(): Promise<ResumoImportacao> {
  const locais = lerProdutosLocais();
  if (!locais) return { novos: 0, atualizados: 0, ignorados: 0, invalidos: 0 };
  return { ...(await sincronizar(locais.produtos)), invalidos: locais.invalidos };
}

/** Só deve ser chamado depois de a migração ter sido confirmada. */
export function apagarProdutosLocais(): void {
  try {
    window.localStorage.removeItem(CHAVE_ARMAZENAMENTO);
  } catch {
    // Armazenamento bloqueado: não há nada a apagar.
  }
}

// ——— Sessão ———

export async function terminarSessao(): Promise<void> {
  const { error } = await clienteSupabase().auth.signOut();
  // Sem rede, o pedido ao servidor falha: apaga-se pelo menos a sessão guardada neste navegador.
  if (error) await clienteSupabase().auth.signOut({ scope: "local" });
  // Não deixar dados de uma sessão visíveis depois de sair.
  carregadoEm = 0;
  definirEstado(CARREGANDO);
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
