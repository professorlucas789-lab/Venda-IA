// Limites de gasto com IA (PRD-V2, decisão D10; contrato de integridade, secção 3.5).
// Função pura: recebe as execuções já lidas da base e decide se uma nova pode correr.
//
// A decisão que conta é a da base (`reservar_execucao`, em SQL, com bloqueio global).
// Este ficheiro repete a mesma regra para o painel e para os testes de paridade (5.4):
// qualquer mudança aqui tem de ser feita também em `privado.custo_que_conta` e em
// `privado.reservar_execucao`, no mesmo commit.
//
// Regras:
// - por execução: a reserva não pode passar de $0,50;
// - por mês e por dia (fuso de Luanda, UTC+1, sem hora de verão), por esta ordem:
//   gasto estimado + reservas abertas + a nova reserva não podem passar do limite;
// - chegar exatamente ao limite é permitido; passar, não.
// As contas são feitas em micro-dólares inteiros para evitar erros de arredondamento.

import { arredondarUsd, formatarUsd } from "@/lib/ia/custos";

export const LIMITES_USD = {
  porExecucao: 0.5,
  porDia: 5,
  porMes: 30
} as const;

export type Limites = { porExecucao: number; porDia: number; porMes: number };

export const ESTADOS_EXECUCAO = [
  "pendente",
  "em_curso",
  "por_reconciliar",
  "concluida",
  "falhou",
  "bloqueada_por_limite"
] as const;

export type EstadoExecucao = (typeof ESTADOS_EXECUCAO)[number];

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
 * Validade de uma reserva: 10 minutos (3.8). As funções do servidor param ao fim de 60 s,
 * por isso uma execução aberta há mais tempo ficou interrompida.
 * Expirada quer dizer "mais de 10 minutos" (como em SQL: `now() - criado_em > interval '10 minutes'`).
 */
export const VALIDADE_RESERVA_MS = 10 * 60 * 1000;

/** Valor máximo aceite numa reserva (igual a `privado.validar_usd`). */
export const USD_MAXIMO = 1000;

const micro = (usd: number) => Math.round(arredondarUsd(usd) * 1_000_000);
const usd = (micros: number) => micros / 1_000_000;

/** Valida um valor em USD como a base (`privado.validar_usd`): finito, ≥ 0, ≤ 1000; arredonda para cima a 6 casas. */
export function validarUsd(valor: unknown, nome: string): number {
  if (typeof valor !== "number" || !Number.isFinite(valor) || valor < 0 || valor > USD_MAXIMO) {
    throw new RangeError(`${nome} tem de ser um número entre 0 e ${USD_MAXIMO}.`);
  }
  return arredondarUsd(valor);
}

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

/** A reserva tem mais de 10 minutos? Datas inválidas contam como expiradas. */
export function reservaExpirada(criadoEm: string, agora: Date): boolean {
  const quando = Date.parse(criadoEm);
  if (Number.isNaN(quando)) return true;
  return agora.getTime() - quando > VALIDADE_RESERVA_MS;
}

/**
 * Quanto uma execução conta para os limites (em micro-dólares), separado em:
 * - `gasto`: custo estimado (tokens reportados) ou custo assumido (resultado desconhecido);
 * - `reservado`: reserva de uma execução ainda aberta e válida.
 *
 * Tabela 3.5 (igual a `privado.custo_que_conta`):
 * | estado               | ≤ 10 min                 | > 10 min                                  |
 * | pendente             | max(estimado, reservado) | 0 (a base passa-a a `falhou`, sem custo)   |
 * | em_curso             | max(estimado, reservado) | max(...) como custo assumido (→ `por_reconciliar`) |
 * | por_reconciliar      | max(...) assumido        | igual                                     |
 * | concluida, falhou    | estimado                 | igual                                     |
 * | bloqueada_por_limite | 0                        | 0                                         |
 */
export function parcelasQueContam(execucao: ExecucaoParaLimite, agora: Date): { gasto: number; reservado: number } {
  const estimado = micro(execucao.custoEstimadoUsd || 0);
  const reserva = Math.max(estimado, micro(execucao.custoPrevistoUsd || 0));
  switch (execucao.estado) {
    case "concluida":
    case "falhou":
      return { gasto: estimado, reservado: 0 };
    case "pendente":
      return reservaExpirada(execucao.criadoEm, agora) ? { gasto: 0, reservado: 0 } : { gasto: 0, reservado: reserva };
    case "em_curso":
      // A IA pode ter consumido tokens: depois de expirar, nunca passa a zero (custo assumido).
      return reservaExpirada(execucao.criadoEm, agora) ? { gasto: reserva, reservado: 0 } : { gasto: 0, reservado: reserva };
    case "por_reconciliar":
      return { gasto: reserva, reservado: 0 };
    case "bloqueada_por_limite":
      return { gasto: 0, reservado: 0 };
    default:
      // Estado desconhecido (não devia existir: a base tem um check). Igual ao SQL: conta 0.
      return { gasto: 0, reservado: 0 };
  }
}

/** Total que uma execução conta para os limites (em micro-dólares). */
export function custoQueConta(execucao: ExecucaoParaLimite, agora: Date): number {
  const { gasto, reservado } = parcelasQueContam(execucao, agora);
  return gasto + reservado;
}

export type Gastos = {
  /** Total que conta para o limite do dia (gasto estimado + reservado agora). */
  diaUsd: number;
  /** Total que conta para o limite do mês (gasto estimado + reservado agora). */
  mesUsd: number;
  gastoDiaUsd: number;
  reservadoDiaUsd: number;
  gastoMesUsd: number;
  reservadoMesUsd: number;
};

export function gastosAtuais(execucoes: readonly ExecucaoParaLimite[], agora: Date): Gastos {
  const inicioDia = inicioDoDiaLuanda(agora).getTime();
  const inicioMes = inicioDoMesLuanda(agora).getTime();
  let gastoDia = 0;
  let reservadoDia = 0;
  let gastoMes = 0;
  let reservadoMes = 0;
  for (const execucao of execucoes) {
    const quando = Date.parse(execucao.criadoEm);
    if (Number.isNaN(quando) || quando < inicioMes) continue;
    const { gasto, reservado } = parcelasQueContam(execucao, agora);
    gastoMes += gasto;
    reservadoMes += reservado;
    if (quando >= inicioDia) {
      gastoDia += gasto;
      reservadoDia += reservado;
    }
  }
  return {
    diaUsd: usd(gastoDia + reservadoDia),
    mesUsd: usd(gastoMes + reservadoMes),
    gastoDiaUsd: usd(gastoDia),
    reservadoDiaUsd: usd(reservadoDia),
    gastoMesUsd: usd(gastoMes),
    reservadoMesUsd: usd(reservadoMes)
  };
}

/**
 * Formata o valor pedido de forma a nunca parecer igual ao limite que ultrapassa.
 * Ex.: $0,500001 aparecia como "$0,50, acima do limite de $0,50"; passa a "$0,500001".
 */
export function formatarAcimaDoLimite(valor: number, limite: number): string {
  const curto = formatarUsd(valor);
  if (valor <= limite || curto !== formatarUsd(limite)) return curto;
  const preciso = arredondarUsd(valor).toFixed(6).replace(/0+$/, "");
  return `$${preciso.replace(".", ",")}`;
}

export function avaliarLimites(params: {
  custoPrevistoUsd: number;
  execucoes: readonly ExecucaoParaLimite[];
  agora: Date;
  limites?: Limites;
}): ResultadoLimites {
  const limites = params.limites ?? LIMITES_USD;
  const reserva = validarUsd(params.custoPrevistoUsd, "O custo previsto");

  const { diaUsd, mesUsd } = gastosAtuais(params.execucoes, params.agora);
  const nova = micro(reserva);
  const base = { gastoDiaUsd: diaUsd, gastoMesUsd: mesUsd };

  if (nova > micro(limites.porExecucao)) {
    return {
      ...base,
      permitido: false,
      motivo: "execucao",
      mensagem: `Este pedido pode custar até ${formatarAcimaDoLimite(reserva, limites.porExecucao)}, acima do limite de ${formatarUsd(limites.porExecucao)} por execução. Nada foi gasto.`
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
