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

/**
 * Gasto global (todas as execuções), ou null se não puder ser lido.
 * Com os privilégios mínimos do contrato (6.5), o `service_role` NÃO tem SELECT nas tabelas,
 * por isso esta leitura pode ser recusada pela base. Nesse caso o painel mostra só as execuções
 * do utilizador (âmbito "utilizador") em vez de falhar a página inteira (correção B.2a).
 * A decisão dos limites não depende disto: é sempre feita pela base em `reservar_execucao`.
 */
async function lerGlobaisOuNulo(admin: SupabaseClient | null, agora: Date, registar: (m: string) => void) {
  if (!admin) return null;
  try {
    return await lerExecucoesGlobaisDoMes(admin, agora);
  } catch (erro) {
    registar(`[ia] gasto global indisponível; a mostrar só as execuções do utilizador: ${erro instanceof Error ? erro.message : String(erro)}`);
    return null;
  }
}

export async function lerEstadoIA(
  supabase: SupabaseClient,
  agora: Date,
  deps: { admin?: SupabaseClient | null; registar?: (m: string) => void } = {}
): Promise<EstadoIA> {
  const registoConfigurado = adminConfigurado();
  const admin = deps.admin !== undefined ? deps.admin : registoConfigurado ? clienteSupabaseAdmin() : null;
  // Aviso e não erro: com o `service_role` sem SELECT (6.5), a recusa é o comportamento normal (EP0).
  const registar = deps.registar ?? ((m: string) => console.warn(m));
  const [minhas, ultimo, globais] = await Promise.all([
    lerExecucoesDoMes(supabase, agora),
    ultimaExecucao(supabase, TIPO_TESTE_LIGACAO),
    lerGlobaisOuNulo(admin, agora, registar)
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
