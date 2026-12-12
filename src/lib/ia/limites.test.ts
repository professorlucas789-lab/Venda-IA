import { describe, expect, it } from "vitest";
import {
  LIMITES_USD,
  avaliarLimites,
  custoQueConta,
  gastosAtuais,
  inicioDoDiaLuanda,
  inicioDoMesLuanda,
  type ExecucaoParaLimite
} from "@/lib/ia/limites";

// 15/12/2026 às 12:00 em Luanda = 11:00 UTC
const AGORA = new Date("2026-12-15T11:00:00Z");

function exec(custo: number, criadoEm = "2026-12-15T09:00:00Z", estado: ExecucaoParaLimite["estado"] = "concluida", previsto = 0): ExecucaoParaLimite {
  return { estado, custoEstimadoUsd: custo, custoPrevistoUsd: previsto, criadoEm };
}

describe("janelas de tempo em Luanda (UTC+1)", () => {
  it("o dia começa às 23:00 UTC do dia anterior", () => {
    expect(inicioDoDiaLuanda(AGORA).toISOString()).toBe("2026-12-14T23:00:00.000Z");
  });
  it("às 23:30 UTC já é o dia seguinte em Luanda", () => {
    expect(inicioDoDiaLuanda(new Date("2026-12-15T23:30:00Z")).toISOString()).toBe("2026-12-15T23:00:00.000Z");
  });
  it("o mês começa a 30/11 às 23:00 UTC", () => {
    expect(inicioDoMesLuanda(AGORA).toISOString()).toBe("2026-11-30T23:00:00.000Z");
  });
  it("31/12 às 23:30 UTC já é janeiro em Luanda", () => {
    expect(inicioDoMesLuanda(new Date("2026-12-31T23:30:00Z")).toISOString()).toBe("2026-12-31T23:00:00.000Z");
  });
});

describe("o que conta para os limites", () => {
  it("concluída e falhada contam o custo real", () => {
    expect(custoQueConta(exec(0.2), AGORA)).toBe(200_000);
    expect(custoQueConta(exec(0.1, undefined, "falhou"), AGORA)).toBe(100_000);
  });
  it("pendente e em curso contam a reserva (o máximo)", () => {
    const recente = "2026-12-15T10:55:00Z"; // 5 min antes de AGORA
    expect(custoQueConta(exec(0, recente, "pendente", 0.3), AGORA)).toBe(300_000);
    expect(custoQueConta(exec(0, recente, "em_curso", 0.3), AGORA)).toBe(300_000);
  });
  it("reserva com mais de 10 minutos expira (execução interrompida)", () => {
    expect(custoQueConta(exec(0, "2026-12-15T10:49:59Z", "em_curso", 0.3), AGORA)).toBe(0);
    expect(custoQueConta(exec(0, "2026-12-15T10:50:00Z", "em_curso", 0.3), AGORA)).toBe(300_000);
  });
  it("bloqueada não conta", () => {
    expect(custoQueConta(exec(0, undefined, "bloqueada_por_limite", 0.5), AGORA)).toBe(0);
  });
  it("separa o dia do mês e ignora meses anteriores", () => {
    const g = gastosAtuais(
      [exec(1, "2026-12-15T09:00:00Z"), exec(2, "2026-12-14T22:59:59Z"), exec(4, "2026-11-30T22:00:00Z")],
      AGORA
    );
    expect(g).toEqual({ diaUsd: 1, mesUsd: 3 });
  });
  it("ignora datas inválidas", () => {
    expect(gastosAtuais([exec(1, "ontem")], AGORA)).toEqual({ diaUsd: 0, mesUsd: 0 });
  });
});

describe("avaliarLimites: fronteiras", () => {
  it("os limites aprovados são $0,50 / $5 / $30", () => {
    expect(LIMITES_USD).toEqual({ porExecucao: 0.5, porDia: 5, porMes: 30 });
  });
  it("sem histórico, uma execução pequena é permitida", () => {
    expect(avaliarLimites({ custoPrevistoUsd: 0.01, execucoes: [], agora: AGORA })).toEqual({
      permitido: true,
      gastoDiaUsd: 0,
      gastoMesUsd: 0
    });
  });
  it("exatamente $0,50 por execução é permitido", () => {
    expect(avaliarLimites({ custoPrevistoUsd: 0.5, execucoes: [], agora: AGORA }).permitido).toBe(true);
  });
  it("$0,500001 por execução é bloqueado", () => {
    const r = avaliarLimites({ custoPrevistoUsd: 0.500001, execucoes: [], agora: AGORA });
    expect(r.permitido).toBe(false);
    if (!r.permitido) {
      expect(r.motivo).toBe("execucao");
      expect(r.mensagem).toContain("$0,50");
      expect(r.mensagem).toContain("Nada foi gasto");
    }
  });
  it("dia: chegar a $5,00 é permitido; passar é bloqueado", () => {
    const hoje = [exec(4.6)];
    expect(avaliarLimites({ custoPrevistoUsd: 0.4, execucoes: hoje, agora: AGORA }).permitido).toBe(true);
    const r = avaliarLimites({ custoPrevistoUsd: 0.400001, execucoes: hoje, agora: AGORA });
    expect(r.permitido).toBe(false);
    if (!r.permitido) {
      expect(r.motivo).toBe("dia");
      expect(r.mensagem).toContain("amanhã");
    }
  });
  it("dia: as reservas das execuções em curso também contam", () => {
    const r = avaliarLimites({ custoPrevistoUsd: 0.5, execucoes: [exec(4.4), exec(0, "2026-12-15T10:58:00Z", "em_curso", 0.2)], agora: AGORA });
    expect(r.permitido).toBe(false);
  });
  it("mês: chegar a $30,00 é permitido; passar é bloqueado (mesmo com o dia livre)", () => {
    const mes = [exec(29.6, "2026-12-10T10:00:00Z")];
    expect(avaliarLimites({ custoPrevistoUsd: 0.4, execucoes: mes, agora: AGORA }).permitido).toBe(true);
    const r = avaliarLimites({ custoPrevistoUsd: 0.400001, execucoes: mes, agora: AGORA });
    expect(r.permitido).toBe(false);
    if (!r.permitido) {
      expect(r.motivo).toBe("mes");
      expect(r.mensagem).toContain("dia 1");
      expect(r.gastoMesUsd).toBe(29.6);
    }
  });
  it("muitas execuções pequenas somam sem erro de arredondamento", () => {
    const dez = Array.from({ length: 10 }, () => exec(0.1));
    const limites = { porExecucao: 10, porDia: 5, porMes: 30 };
    expect(avaliarLimites({ custoPrevistoUsd: 4, execucoes: dez, agora: AGORA, limites }).permitido).toBe(true);
    expect(avaliarLimites({ custoPrevistoUsd: 4.000001, execucoes: dez, agora: AGORA, limites }).permitido).toBe(false);
  });
  it("rejeita custo previsto inválido", () => {
    expect(() => avaliarLimites({ custoPrevistoUsd: -1, execucoes: [], agora: AGORA })).toThrow(RangeError);
  });
});
