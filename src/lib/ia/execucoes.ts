import "server-only";
import type { clienteSupabaseServidor } from "@/lib/supabase/servidor";
import { inicioDoMesLuanda, type EstadoExecucao, type ExecucaoParaLimite } from "@/lib/ia/limites";

type Supabase = Awaited<ReturnType<typeof clienteSupabaseServidor>>;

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
  erro: string | null;
  criado_em: string;
  concluido_em: string | null;
};

const COLUNAS =
  "id, agente, tipo, estado, modelo, tokens_entrada, tokens_saida, custo_previsto_usd, custo_estimado_usd, erro, criado_em, concluido_em";

/** O Postgres devolve numeric como texto; converte com segurança. */
export function numero(valor: number | string | null | undefined): number {
  const n = typeof valor === "string" ? Number.parseFloat(valor) : (valor ?? 0);
  return Number.isFinite(n) ? n : 0;
}

export function paraLimite(linha: LinhaExecucao): ExecucaoParaLimite {
  return {
    estado: linha.estado,
    custoEstimadoUsd: numero(linha.custo_estimado_usd),
    custoPrevistoUsd: numero(linha.custo_previsto_usd),
    criadoEm: linha.criado_em
  };
}

/** Execuções do mês corrente (fuso de Luanda). O RLS garante que só vêm as do utilizador. */
export async function lerExecucoesDoMes(supabase: Supabase, agora: Date): Promise<LinhaExecucao[]> {
  const { data, error } = await supabase
    .from("execucoes")
    .select(COLUNAS)
    .gte("criado_em", inicioDoMesLuanda(agora).toISOString())
    .order("criado_em", { ascending: false })
    .limit(5000);
  if (error) throw new Error(`Não foi possível ler o histórico de execuções: ${error.message}`);
  return (data ?? []) as LinhaExecucao[];
}

export async function ultimaExecucao(supabase: Supabase, tipo: string): Promise<LinhaExecucao | null> {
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
