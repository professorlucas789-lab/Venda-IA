// Limites de gasto com IA (PRD-V2, decisão D10; MVP-0, critério 4).
// Função pura: recebe as execuções já lidas da base e decide se uma nova pode correr.
//
// Regras:
// - por execução: o custo máximo previsto não pode passar de $0,50;
// - por dia e por mês (fuso de Luanda, UTC+1, sem hora de verão): o gasto já feito
//   + as reservas das execuções ainda abertas + a nova execução não podem passar do limite;
// - chegar exatamente ao limite é permitido; passar, não.
// As contas são feitas em micro-dólares inteiros para evitar erros de arredondamento.

import { formatarUsd } from "@/lib/ia/custos";

export const LIMITES_USD = {
  porExecucao: 0.5,
  porDia: 5,
  porMes: 30
} as const;

export type Limites = { porExecucao: number; porDia: number; porMes: number };

export type EstadoExecucao = "pendente" | "em_curso" | "concluida" | "falhou" | "bloqueada_por_limite";

export type ExecucaoParaLimite = {
  estado: EstadoExecucao;
  custoEstimadoUsd: number;
  custoPrevistoUsd: number;
  criadoEm: string; // ISO 8601
};

export type ResultadoLimites =
  | { permitido: true; gastoDiaUsd: number; gastoMesUsd: number }
  | {
      permitido: false;
      motivo: "execucao" | "dia" | "mes";
      mensagem: string;
      gastoDiaUsd: number;
      gastoMesUsd: number;
    };

const FUSO_LUANDA_MS = 60 * 60 * 1000; // UTC+1

/**
 * Uma reserva (pendente/em curso) expira ao fim de 10 minutos: as funções do servidor
 * param ao fim de 60 s, por isso uma execução mais antiga ficou interrompida e não gasta mais.
 */
export const VALIDADE_RESERVA_MS = 10 * 60 * 1000;

const micro = (usd: number) => Math.round(usd * 1_000_000);
const usd = (micros: number) => micros / 1_000_000;

/** Início do dia em Luanda (00:00 hora local), devolvido como instante UTC. */
export function inicioDoDiaLuanda(agora: Date): Date {
  const local = new Date(agora.getTime() + FUSO_LUANDA_MS);
  const meiaNoiteLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(meiaNoiteLocal - FUSO_LUANDA_MS);
}

/** Início do mês em Luanda (dia 1, 00:00 hora local), devolvido como instante UTC. */
export function inicioDoMesLuanda(agora: Date): Date {
  const local = new Date(agora.getTime() + FUSO_LUANDA_MS);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) - FUSO_LUANDA_MS);
}

/** Quanto uma execução conta para os limites (em micro-dólares). */
export function custoQueConta(execucao: ExecucaoParaLimite, agora: Date): number {
  switch (execucao.estado) {
    case "concluida":
    case "falhou":
      return micro(execucao.custoEstimadoUsd);
    case "pendente":
    case "em_curso": {
      // Ainda não terminou: conta a reserva (o máximo possível), enquanto for válida.
      const expirou = agora.getTime() - Date.parse(execucao.criadoEm) > VALIDADE_RESERVA_MS;
      if (expirou) return micro(execucao.custoEstimadoUsd);
      return Math.max(micro(execucao.custoEstimadoUsd), micro(execucao.custoPrevistoUsd));
    }
    case "bloqueada_por_limite":
      return 0;
  }
}

export function gastosAtuais(execucoes: readonly ExecucaoParaLimite[], agora: Date): { diaUsd: number; mesUsd: number } {
  const inicioDia = inicioDoDiaLuanda(agora).getTime();
  const inicioMes = inicioDoMesLuanda(agora).getTime();
  let dia = 0;
  let mes = 0;
  for (const execucao of execucoes) {
    const quando = Date.parse(execucao.criadoEm);
    if (Number.isNaN(quando)) continue;
    const valor = custoQueConta(execucao, agora);
    if (quando >= inicioMes) mes += valor;
    if (quando >= inicioDia) dia += valor;
  }
  return { diaUsd: usd(dia), mesUsd: usd(mes) };
}

export function avaliarLimites(params: {
  custoPrevistoUsd: number;
  execucoes: readonly ExecucaoParaLimite[];
  agora: Date;
  limites?: Limites;
}): ResultadoLimites {
  const limites = params.limites ?? LIMITES_USD;
  if (!Number.isFinite(params.custoPrevistoUsd) || params.custoPrevistoUsd < 0) {
    throw new RangeError("O custo previsto tem de ser um número igual ou maior que zero.");
  }

  const { diaUsd, mesUsd } = gastosAtuais(params.execucoes, params.agora);
  const nova = micro(params.custoPrevistoUsd);
  const base = { gastoDiaUsd: diaUsd, gastoMesUsd: mesUsd };

  if (nova > micro(limites.porExecucao)) {
    return {
      ...base,
      permitido: false,
      motivo: "execucao",
      mensagem: `Este pedido pode custar até ${formatarUsd(params.custoPrevistoUsd)}, acima do limite de ${formatarUsd(limites.porExecucao)} por execução. Nada foi gasto.`
    };
  }
  if (micro(mesUsd) + nova > micro(limites.porMes)) {
    return {
      ...base,
      permitido: false,
      motivo: "mes",
      mensagem: `Chegou ao limite de ${formatarUsd(limites.porMes)} deste mês (já usou ${formatarUsd(mesUsd)}). Nada foi gasto. O limite renova no dia 1.`
    };
  }
  if (micro(diaUsd) + nova > micro(limites.porDia)) {
    return {
      ...base,
      permitido: false,
      motivo: "dia",
      mensagem: `Chegou ao limite de ${formatarUsd(limites.porDia)} de hoje (já usou ${formatarUsd(diaUsd)}). Nada foi gasto. Pode continuar amanhã.`
    };
  }
  return { ...base, permitido: true };
}
