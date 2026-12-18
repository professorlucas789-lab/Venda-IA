import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inicioDoMesLuanda, type EstadoExecucao, type ExecucaoParaLimite } from "@/lib/ia/limites";

/** Leituras de `execucoes`. Só leitura: as escritas passam pelas funções financeiras (financeiro.ts). */

export type OrigemCusto = "tokens_reportados" | "reserva_assumida" | "sem_custo";

export type LinhaExecucao = {
  id: string;
  agente: string;
  tipo: string;
  estado: EstadoExecucao;
  modelo: string | null;
  tokens_entrada: number;
  tokens_saida: number;
  custo_previsto_usd: number | string;
  custo_estimado_usd: number | string;
  origem_custo: OrigemCusto | null;
  erro: string | null;
  criado_em: string;
  concluido_em: string | null;
};

const COLUNAS =
  "id, agente, tipo, estado, modelo, tokens_entrada, tokens_saida, custo_previsto_usd, custo_estimado_usd, origem_custo, erro, criado_em, concluido_em";

/** Colunas mínimas para o gasto global (não lê textos de erro nem de outros utilizadores). */
const COLUNAS_LIMITES = "estado, custo_previsto_usd, custo_estimado_usd, criado_em";

/** O Postgres devolve numeric como texto; converte com segurança. */
export function numero(valor: number | string | null | undefined): number {
  const n = typeof valor === "string" ? Number.parseFloat(valor) : (valor ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function paraLimite(linha: Pick<LinhaExecucao, "estado" | "custo_estimado_usd" | "custo_previsto_usd" | "criado_em">): ExecucaoParaLimite {
  return {
    estado: linha.estado,
    custoEstimadoUsd: numero(linha.custo_estimado_usd),
    custoPrevistoUsd: numero(linha.custo_previsto_usd),
    criadoEm: linha.criado_em
  };
}

/** Execuções do mês corrente (fuso de Luanda) do utilizador da sessão (o RLS filtra). */
export async function lerExecucoesDoMes(supabase: SupabaseClient, agora: Date): Promise<LinhaExecucao[]> {
  const { data, error } = await supabase
    .from("execucoes")
    .select(COLUNAS)
    .gte("criado_em", inicioDoMesLuanda(agora).toISOString())
    .order("criado_em", { ascending: false })
    .limit(5000);
  if (error) throw new Error(`Não foi possível ler o histórico de execuções: ${error.message}`);
  return (data ?? []) as LinhaExecucao[];
}

/**
 * Execuções do mês de TODOS os utilizadores, só com as colunas dos limites (os limites são
 * globais, D-G6-2). Exige o cliente com a chave secreta (`clienteSupabaseAdmin`).
 */
export async function lerExecucoesGlobaisDoMes(admin: SupabaseClient, agora: Date): Promise<ExecucaoParaLimite[]> {
  const { data, error } = await admin
    .from("execucoes")
    .select(COLUNAS_LIMITES)
    .gte("criado_em", inicioDoMesLuanda(agora).toISOString())
    .limit(20000);
  if (error) throw new Error(`Não foi possível ler o gasto global: ${error.message}`);
  return ((data ?? []) as Array<Pick<LinhaExecucao, "estado" | "custo_estimado_usd" | "custo_previsto_usd" | "criado_em">>).map(paraLimite);
}

export async function ultimaExecucao(supabase: SupabaseClient, tipo: string): Promise<LinhaExecucao | null> {
  const { data, error } = await supabase
    .from("execucoes")
    .select(COLUNAS)
    .eq("tipo", tipo)
    .order("criado_em", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`Não foi possível ler a última execução: ${error.message}`);
  return (data as LinhaExecucao | null) ?? null;
}

/** Uma execução do utilizador da sessão, por id (o RLS garante que é dele). */
export async function execucaoPorId(supabase: SupabaseClient, id: string): Promise<LinhaExecucao | null> {
  const { data, error } = await supabase.from("execucoes").select(COLUNAS).eq("id", id).maybeSingle();
  if (error) throw new Error(`Não foi possível ler a execução: ${error.message}`);
  return (data as LinhaExecucao | null) ?? null;
}
