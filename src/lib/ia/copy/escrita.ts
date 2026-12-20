// Chamadas às funções de escrita do servidor (migração 20261221120000, etapa 1B1).
//
// Cada função chama UMA função da base por RPC, com o cliente da chave secreta (`service_role`).
// O `user_id` vem sempre da sessão verificada (`getClaims`), nunca do pedido (D-G6-1).
// Este módulo não escreve diretamente em nenhuma tabela.

import type { ClienteRpc } from "@/lib/ia/financeiro";
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";

export type MotivoVersao = "inicial" | "correcao" | "nova_tentativa";
export type EstadoEntregavel =
  | "rascunho"
  | "em_revisao"
  | "corrigir"
  | "aguarda_aprovacao"
  | "aprovado"
  | "rejeitado"
  | "falhou";

/** Erro devolvido por uma função de escrita, com o código lido da mensagem da base. */
export class ErroEscrita extends Error {
  constructor(
    public readonly operacao: string,
    /** Primeira palavra da mensagem da base (ex.: `geracao_em_curso`) ou `comunicacao`. */
    public readonly codigo: string,
    mensagem: string,
    public readonly sqlstate?: string
  ) {
    super(`${operacao}: ${mensagem}`);
    this.name = "ErroEscrita";
  }
}

/** `geracao_em_curso: já há…` → `geracao_em_curso`. */
export function codigoDaMensagem(mensagem: string): string {
  const m = /^([a-z_]+)/.exec(mensagem.trim());
  return m ? m[1] : "desconhecido";
}

async function chamar(cliente: ClienteRpc, funcao: string, argumentos: Record<string, unknown>): Promise<Record<string, unknown>> {
  let r: Awaited<ReturnType<ClienteRpc["rpc"]>>;
  try {
    r = await cliente.rpc(funcao, argumentos);
  } catch (erro) {
    throw new ErroEscrita(funcao, "comunicacao", erro instanceof Error ? erro.message : String(erro));
  }
  if (r.error) throw new ErroEscrita(funcao, codigoDaMensagem(r.error.message), r.error.message, r.error.code);
  if (!r.data || typeof r.data !== "object" || Array.isArray(r.data)) {
    throw new ErroEscrita(funcao, "resposta_inesperada", "resposta inesperada da base");
  }
  return r.data as Record<string, unknown>;
}

export type VersaoCriada = {
  id: string;
  grupoId: string;
  versao: number;
  estado: EstadoEntregavel;
  produtoId: string;
  repetida: boolean;
};

export async function criarVersao(
  cliente: ClienteRpc,
  p: {
    userId: string;
    ofertaId: string;
    chave: string;
    motivo: MotivoVersao;
    grupoId: string | null;
    contextoGeracao: Record<string, unknown>;
  }
): Promise<VersaoCriada> {
  const r = await chamar(cliente, "criar_versao_entregavel", {
    p_user_id: p.userId,
    p_oferta_id: p.ofertaId,
    p_chave_idempotencia: p.chave,
    p_motivo: p.motivo,
    p_grupo_id: p.grupoId,
    p_contexto_geracao: p.contextoGeracao
  });
  if (typeof r.id !== "string" || typeof r.grupo_id !== "string" || typeof r.versao !== "number" || typeof r.estado !== "string") {
    throw new ErroEscrita("criar_versao_entregavel", "resposta_inesperada", "resposta incompleta da base");
  }
  return {
    id: r.id,
    grupoId: r.grupo_id,
    versao: r.versao,
    estado: r.estado as EstadoEntregavel,
    produtoId: String(r.produto_id ?? ""),
    repetida: r.repetida === true
  };
}

export async function ligarExecucao(cliente: ClienteRpc, p: { userId: string; execucaoId: string; entregavelId: string }) {
  await chamar(cliente, "ligar_execucao_entregavel", {
    p_user_id: p.userId,
    p_execucao_id: p.execucaoId,
    p_entregavel_id: p.entregavelId
  });
}

export async function gravarConteudo(
  cliente: ClienteRpc,
  p: { userId: string; entregavelId: string; conteudo: ConteudoCopy; execucaoId: string }
) {
  await chamar(cliente, "gravar_conteudo_entregavel", {
    p_user_id: p.userId,
    p_id: p.entregavelId,
    p_conteudo: p.conteudo,
    p_execucao_id: p.execucaoId
  });
}

export async function gravarParecer(
  cliente: ClienteRpc,
  p: { userId: string; entregavelId: string; parecer: ParecerRevisor; revisorExecucaoId: string | null }
): Promise<EstadoEntregavel> {
  const r = await chamar(cliente, "gravar_parecer_entregavel", {
    p_user_id: p.userId,
    p_id: p.entregavelId,
    p_parecer: p.parecer,
    p_revisor_execucao_id: p.revisorExecucaoId
  });
  return (typeof r.estado === "string" ? r.estado : p.parecer.resultado === "aprovado" ? "aguarda_aprovacao" : "corrigir") as EstadoEntregavel;
}

/** Motivo técnico da falha: 1 a 500 caracteres depois de retirar os espaços. */
export function motivoFalha(texto: string): string {
  const limpo = texto.trim().replace(/\s+/g, " ");
  return ([...limpo].slice(0, 500).join("") || "falha sem descrição").trim();
}

export async function marcarFalha(cliente: ClienteRpc, p: { userId: string; entregavelId: string; motivo: string }) {
  await chamar(cliente, "marcar_falha_entregavel", {
    p_user_id: p.userId,
    p_id: p.entregavelId,
    p_motivo: motivoFalha(p.motivo)
  });
}
