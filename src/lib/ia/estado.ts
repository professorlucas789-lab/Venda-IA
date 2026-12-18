import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adminConfigurado, clienteSupabaseAdmin } from "@/lib/supabase/admin";
import { chaveIAConfigurada } from "@/lib/ia/cliente";
import { lerExecucoesDoMes, lerExecucoesGlobaisDoMes, numero, paraLimite, ultimaExecucao } from "@/lib/ia/execucoes";
import { mensagemDoRegisto } from "@/lib/ia/erros";
import { TIPO_TESTE_LIGACAO } from "@/lib/ia/teste-ligacao";
import { LIMITES_USD, gastosAtuais, type EstadoExecucao, type Gastos } from "@/lib/ia/limites";

export type EstadoIA = {
  chaveConfigurada: boolean;
  /** A chave secreta do Supabase (funções financeiras) está configurada neste ambiente? */
  registoConfigurado: boolean;
  limites: { porExecucao: number; porDia: number; porMes: number };
  /**
   * Valores que contam para os limites, calculados por `limites.ts` (regra 3.5).
   * `global`: todas as execuções (os limites são globais); `utilizador`: só as da sessão
   * (usado quando a chave secreta não está configurada e o global não pode ser lido).
   */
  ambito: "global" | "utilizador";
  gastos: Gastos;
  /** Gasto estimado do mês só do utilizador da sessão. */
  meuGastoMesUsd: number;
  ultimoTeste: {
    estado: EstadoExecucao;
    criadoEm: string;
    modelo: string | null;
    custoUsd: number;
    /** Explicação simples do problema do último teste (sem detalhes técnicos). */
    problema: string | null;
  } | null;
};

export async function lerEstadoIA(supabase: SupabaseClient, agora: Date): Promise<EstadoIA> {
  const registoConfigurado = adminConfigurado();
  const [minhas, ultimo, globais] = await Promise.all([
    lerExecucoesDoMes(supabase, agora),
    ultimaExecucao(supabase, TIPO_TESTE_LIGACAO),
    registoConfigurado ? lerExecucoesGlobaisDoMes(clienteSupabaseAdmin(), agora) : Promise.resolve(null)
  ]);
  const minhasParaLimite = minhas.map(paraLimite);
  const gastos = gastosAtuais(globais ?? minhasParaLimite, agora);
  return {
    chaveConfigurada: chaveIAConfigurada(),
    registoConfigurado,
    limites: { ...LIMITES_USD },
    ambito: globais ? "global" : "utilizador",
    gastos,
    meuGastoMesUsd: gastosAtuais(minhasParaLimite, agora).gastoMesUsd,
    ultimoTeste: ultimo
      ? {
          estado: ultimo.estado,
          criadoEm: ultimo.criado_em,
          modelo: ultimo.modelo,
          custoUsd: numero(ultimo.custo_estimado_usd),
          problema: ultimo.estado === "concluida" ? null : mensagemDoRegisto(ultimo.estado, ultimo.erro)
        }
      : null
  };
}
