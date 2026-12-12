import "server-only";
import type { clienteSupabaseServidor } from "@/lib/supabase/servidor";
import { chaveIAConfigurada } from "@/lib/ia/cliente";
import { lerExecucoesDoMes, numero, paraLimite, ultimaExecucao } from "@/lib/ia/execucoes";
import { mensagemDoRegisto } from "@/lib/ia/erros";
import { LIMITES_USD, gastosAtuais, type EstadoExecucao } from "@/lib/ia/limites";

type Supabase = Awaited<ReturnType<typeof clienteSupabaseServidor>>;

export const TIPO_TESTE_LIGACAO = "teste_ligacao";

export type EstadoIA = {
  chaveConfigurada: boolean;
  limites: { porExecucao: number; porDia: number; porMes: number };
  gastoDiaUsd: number;
  gastoMesUsd: number;
  ultimoTeste: {
    estado: EstadoExecucao;
    criadoEm: string;
    modelo: string | null;
    custoUsd: number;
    /** Explicação simples do problema do último teste (sem detalhes técnicos). */
    problema: string | null;
  } | null;
};

export async function lerEstadoIA(supabase: Supabase, agora: Date): Promise<EstadoIA> {
  const [execucoes, ultimo] = await Promise.all([
    lerExecucoesDoMes(supabase, agora),
    ultimaExecucao(supabase, TIPO_TESTE_LIGACAO)
  ]);
  const { diaUsd, mesUsd } = gastosAtuais(execucoes.map(paraLimite), agora);
  return {
    chaveConfigurada: chaveIAConfigurada(),
    limites: { ...LIMITES_USD },
    gastoDiaUsd: diaUsd,
    gastoMesUsd: mesUsd,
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
