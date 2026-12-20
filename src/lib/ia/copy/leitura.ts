import "server-only";
// Leituras da geração, sempre com o cliente da SESSÃO do utilizador (chave publicável + RLS).
// Nenhuma escrita: as escritas passam pelas funções da base (escrita.ts e financeiro.ts).

import type { SupabaseClient } from "@supabase/supabase-js";
import { COLUNAS_OFERTA, COLUNAS_PRODUTO, linhaParaOferta, linhaParaProduto, type LinhaOferta, type LinhaProduto } from "@/lib/supabase/mapeamento";
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";
import type { EstadoEntregavel, MotivoVersao } from "@/lib/ia/copy/escrita";
import type { DadosGeracao, MarcaGeracao, VersaoLida } from "@/lib/ia/copy/geracao";
import { validarConteudoCopy, validarParecerRevisor } from "@/lib/ia/copy/validacao";

export const COLUNAS_ENTREGAVEL =
  "id,grupo_id,oferta_id,produto_id,versao,motivo_versao,estado,conteudo,parecer_revisor,comentario,motivo_falha,validado_preferencia,validado_tecnica,validado_comercial,mercado,idioma,moeda,criado_em,atualizado_em";

export type LinhaEntregavel = {
  id: string;
  grupo_id: string;
  oferta_id: string;
  produto_id: string;
  versao: number;
  motivo_versao: MotivoVersao;
  estado: EstadoEntregavel;
  conteudo: unknown;
  parecer_revisor: unknown;
  comentario: string | null;
  motivo_falha: string | null;
  validado_preferencia: boolean;
  validado_tecnica: boolean;
  validado_comercial: boolean;
  mercado: string;
  idioma: string;
  moeda: string;
  criado_em: string;
  atualizado_em: string;
};

/** Conteúdo `{}` (a gerar ou falhado) ou inválido → null. */
function conteudoOuNulo(v: unknown): ConteudoCopy | null {
  return validarConteudoCopy(v) === null ? (v as ConteudoCopy) : null;
}

function parecerOuNulo(v: unknown): ParecerRevisor | null {
  return v !== null && validarParecerRevisor(v) === null ? (v as ParecerRevisor) : null;
}

export function linhaParaVersao(l: LinhaEntregavel): VersaoLida {
  return {
    id: l.id,
    grupoId: l.grupo_id,
    ofertaId: l.oferta_id,
    versao: l.versao,
    estado: l.estado,
    conteudo: conteudoOuNulo(l.conteudo),
    parecer: parecerOuNulo(l.parecer_revisor),
    comentario: l.comentario,
    motivoFalha: l.motivo_falha,
    atualizadoEm: l.atualizado_em
  };
}

export class ErroLeitura extends Error {
  constructor(operacao: string, mensagem: string) {
    super(`${operacao}: ${mensagem}`);
    this.name = "ErroLeitura";
  }
}

export async function carregarDados(s: SupabaseClient, ofertaId: string): Promise<DadosGeracao | null> {
  const o = await s.from("ofertas").select(COLUNAS_OFERTA).eq("id", ofertaId).maybeSingle<LinhaOferta>();
  if (o.error) throw new ErroLeitura("ofertas", o.error.message);
  if (!o.data) return null;
  const oferta = linhaParaOferta(o.data);
  if (!oferta.ok) throw new ErroLeitura("ofertas", "oferta inválida na base");

  const p = await s.from("produtos").select(COLUNAS_PRODUTO).eq("id", oferta.valor.produtoId).maybeSingle<LinhaProduto>();
  if (p.error) throw new ErroLeitura("produtos", p.error.message);
  if (!p.data) return null;
  const produto = linhaParaProduto(p.data);
  if (!produto.ok) throw new ErroLeitura("produtos", "produto inválido na base");

  // Marca mais recente do utilizador (a gestão de marcas não faz parte do MVP-1).
  const m = await s
    .from("marcas")
    .select("id,nome,tom_de_voz,publico,palavras_proibidas")
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle<{ id: string; nome: string; tom_de_voz: string | null; publico: string | null; palavras_proibidas: string[] | null }>();
  if (m.error) throw new ErroLeitura("marcas", m.error.message);
  const marca: MarcaGeracao | null = m.data
    ? {
        id: m.data.id,
        nome: m.data.nome,
        tomDeVoz: m.data.tom_de_voz,
        publico: m.data.publico,
        palavrasProibidas: m.data.palavras_proibidas ?? []
      }
    : null;

  // Preferências autorizadas (contrato 2.2): ativas, âmbito geral, copy ou conversa.
  const pr = await s
    .from("preferencias")
    .select("id,texto")
    .eq("ativa", true)
    .in("ambito", ["geral", "copy", "conversa"])
    .order("criado_em", { ascending: true })
    .limit(50)
    .returns<Array<{ id: string; texto: string }>>();
  if (pr.error) throw new ErroLeitura("preferencias", pr.error.message);

  return { produto: produto.valor, oferta: oferta.valor, marca, preferencias: pr.data ?? [] };
}

async function umaVersao(
  consulta: PromiseLike<{ data: LinhaEntregavel | null; error: { message: string } | null }>
): Promise<VersaoLida | null> {
  const r = await consulta;
  if (r.error) throw new ErroLeitura("entregaveis", r.error.message);
  return r.data ? linhaParaVersao(r.data) : null;
}

export function versaoPorId(s: SupabaseClient, id: string) {
  return umaVersao(s.from("entregaveis").select(COLUNAS_ENTREGAVEL).eq("id", id).maybeSingle<LinhaEntregavel>());
}

export function versaoViva(s: SupabaseClient, grupoId: string) {
  return umaVersao(
    s.from("entregaveis").select(COLUNAS_ENTREGAVEL).eq("grupo_id", grupoId).order("versao", { ascending: false }).limit(1).maybeSingle<LinhaEntregavel>()
  );
}

export function versaoEmCurso(s: SupabaseClient, ofertaId: string) {
  return umaVersao(
    s
      .from("entregaveis")
      .select(COLUNAS_ENTREGAVEL)
      .eq("oferta_id", ofertaId)
      .eq("tipo", "textos")
      .in("estado", ["rascunho", "em_revisao"])
      .limit(1)
      .maybeSingle<LinhaEntregavel>()
  );
}

/** Custos de uma versão, derivados das execuções ligadas (fonte única: `execucoes`). */
export type CustosVersao = { modelos: string[]; tokensEntrada: number; tokensSaida: number; autorizadoUsd: number; efetivoUsd: number };

export type VersaoComCustos = VersaoLida & {
  motivoVersao: MotivoVersao;
  validacao: { preferencia: boolean; tecnica: boolean; comercial: boolean };
  criadoEm: string;
  custos: CustosVersao;
};

function num(v: number | string | null | undefined): number {
  const n = typeof v === "string" ? Number.parseFloat(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : 0;
}

/** Todas as versões de textos da oferta, da mais recente para a mais antiga, com os custos. */
export async function listarVersoes(s: SupabaseClient, ofertaId: string): Promise<VersaoComCustos[]> {
  const r = await s
    .from("entregaveis")
    .select(COLUNAS_ENTREGAVEL)
    .eq("oferta_id", ofertaId)
    .eq("tipo", "textos")
    .order("criado_em", { ascending: false })
    .order("versao", { ascending: false })
    .limit(100)
    .returns<LinhaEntregavel[]>();
  if (r.error) throw new ErroLeitura("entregaveis", r.error.message);
  const linhas = r.data ?? [];
  if (linhas.length === 0) return [];

  const ex = await s
    .from("execucoes")
    .select("entregavel_id,modelo,tokens_entrada,tokens_saida,custo_previsto_usd,custo_estimado_usd")
    .in("entregavel_id", linhas.map((l) => l.id))
    .returns<
      Array<{
        entregavel_id: string;
        modelo: string | null;
        tokens_entrada: number | null;
        tokens_saida: number | null;
        custo_previsto_usd: number | string | null;
        custo_estimado_usd: number | string | null;
      }>
    >();
  if (ex.error) throw new ErroLeitura("execucoes", ex.error.message);

  const custos = new Map<string, CustosVersao>();
  for (const e of ex.data ?? []) {
    const c = custos.get(e.entregavel_id) ?? { modelos: [], tokensEntrada: 0, tokensSaida: 0, autorizadoUsd: 0, efetivoUsd: 0 };
    if (e.modelo && !c.modelos.includes(e.modelo)) c.modelos.push(e.modelo);
    c.tokensEntrada += e.tokens_entrada ?? 0;
    c.tokensSaida += e.tokens_saida ?? 0;
    c.autorizadoUsd += num(e.custo_previsto_usd);
    c.efetivoUsd += num(e.custo_estimado_usd);
    custos.set(e.entregavel_id, c);
  }

  return linhas.map((l) => ({
    ...linhaParaVersao(l),
    motivoVersao: l.motivo_versao,
    validacao: { preferencia: l.validado_preferencia, tecnica: l.validado_tecnica, comercial: l.validado_comercial },
    criadoEm: l.criado_em,
    custos: custos.get(l.id) ?? { modelos: [], tokensEntrada: 0, tokensSaida: 0, autorizadoUsd: 0, efetivoUsd: 0 }
  }));
}
