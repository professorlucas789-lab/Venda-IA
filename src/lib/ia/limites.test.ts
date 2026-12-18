import { describe, expect, it } from "vitest";
import {
  LIMITES_USD,
  avaliarLimites,
  custoQueConta,
  formatarAcimaDoLimite,
  gastosAtuais,
  inicioDoDiaLuanda,
  inicioDoMesLuanda,
  parcelasQueContam,
  validarUsd,
  type EstadoExecucao,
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
  // Regra antiga (MVP-0): qualquer reserva expirada contava só o custo estimado (0 se a gravação
  // final falhou). Reescrita para a regra 3.5 do contrato de integridade:
  it("reserva com mais de 10 minutos: pendente conta 0; em_curso conta a reserva inteira (nunca 0)", () => {
    expect(custoQueConta(exec(0, "2026-12-15T10:49:59Z", "pendente", 0.3), AGORA)).toBe(0);
    expect(custoQueConta(exec(0, "2026-12-15T10:49:59Z", "em_curso", 0.3), AGORA)).toBe(300_000);
    expect(custoQueConta(exec(0, "2026-12-15T10:50:00Z", "pendente", 0.3), AGORA)).toBe(300_000);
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
    expect(g).toMatchObject({ diaUsd: 1, mesUsd: 3 });
  });
  it("ignora datas inválidas", () => {
    expect(gastosAtuais([exec(1, "ontem")], AGORA)).toMatchObject({ diaUsd: 0, mesUsd: 0 });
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

describe("regra 3.5: os 5 estados, dentro e fora da validade (9:59 e 10:01 min)", () => {
  const aos959 = "2026-12-15T10:50:01Z"; // 9:59 antes de AGORA
  const aos1001 = "2026-12-15T10:49:59Z"; // 10:01 antes de AGORA
  // [estado, conta com 9:59 (micro-USD), conta com 10:01, parcela com 10:01]
  const casos: Array<[EstadoExecucao, number, number, "gasto" | "reservado" | "nenhuma"]> = [
    ["pendente", 500_000, 0, "nenhuma"],
    ["em_curso", 500_000, 500_000, "gasto"],
    ["por_reconciliar", 500_000, 500_000, "gasto"],
    ["concluida", 120_000, 120_000, "gasto"],
    ["falhou", 120_000, 120_000, "gasto"],
    ["bloqueada_por_limite", 0, 0, "nenhuma"]
  ];
  it.each(casos)("%s", (estado, aos959Esperado, aos1001Esperado, parcela) => {
    expect(custoQueConta(exec(0.12, aos959, estado, 0.5), AGORA)).toBe(aos959Esperado);
    expect(custoQueConta(exec(0.12, aos1001, estado, 0.5), AGORA)).toBe(aos1001Esperado);
    const p = parcelasQueContam(exec(0.12, aos1001, estado, 0.5), AGORA);
    if (parcela === "gasto") expect(p).toEqual({ gasto: aos1001Esperado, reservado: 0 });
    if (parcela === "nenhuma") expect(p).toEqual({ gasto: 0, reservado: 0 });
  });
  it("concluída e falhada contam o estimado mesmo que a reserva fosse maior", () => {
    expect(custoQueConta(exec(0.12, aos959, "concluida", 0.5), AGORA)).toBe(120_000);
  });
  it("aberta e válida conta como 'reservado agora'; expirada em curso passa a 'gasto' (custo assumido)", () => {
    expect(parcelasQueContam(exec(0, aos959, "pendente", 0.5), AGORA)).toEqual({ gasto: 0, reservado: 500_000 });
    expect(parcelasQueContam(exec(0, aos959, "em_curso", 0.5), AGORA)).toEqual({ gasto: 0, reservado: 500_000 });
    expect(parcelasQueContam(exec(0, aos1001, "em_curso", 0.5), AGORA)).toEqual({ gasto: 500_000, reservado: 0 });
  });
  it("em curso com estimado maior que a reserva conta o estimado", () => {
    expect(custoQueConta(exec(0.7, aos959, "em_curso", 0.5), AGORA)).toBe(700_000);
  });
  it("data inválida numa reserva aberta conta como expirada", () => {
    expect(custoQueConta(exec(0, "ontem", "pendente", 0.5), AGORA)).toBe(0);
    expect(custoQueConta(exec(0, "ontem", "em_curso", 0.5), AGORA)).toBe(500_000);
  });
});

describe("gastosAtuais: gasto estimado separado de reservado agora", () => {
  it("separa as duas parcelas e soma-as no total", () => {
    const g = gastosAtuais(
      [
        exec(1.25, "2026-12-15T09:00:00Z", "concluida"),
        exec(0, "2026-12-15T10:58:00Z", "em_curso", 0.3),
        exec(0, "2026-12-15T10:59:00Z", "pendente", 0.2),
        exec(0, "2026-12-15T08:00:00Z", "por_reconciliar", 0.5),
        exec(2, "2026-12-10T10:00:00Z", "concluida")
      ],
      AGORA
    );
    expect(g).toEqual({
      diaUsd: 2.25,
      mesUsd: 4.25,
      gastoDiaUsd: 1.75,
      reservadoDiaUsd: 0.5,
      gastoMesUsd: 3.75,
      reservadoMesUsd: 0.5
    });
  });
});

describe("validação dos valores (igual a privado.validar_usd)", () => {
  it.each([[-0.01], [Number.NaN], [Number.POSITIVE_INFINITY], [1000.01], [null], ["0.1"]])("%s é recusado", (valor) => {
    expect(() => validarUsd(valor, "x")).toThrow(RangeError);
    expect(() => avaliarLimites({ custoPrevistoUsd: valor as number, execucoes: [], agora: AGORA })).toThrow(RangeError);
  });
  it("arredonda para cima a 6 casas", () => {
    expect(validarUsd(0.1234561, "x")).toBe(0.123457);
    expect(validarUsd(1000, "x")).toBe(1000);
  });
});

describe("mensagem do limite por execução (defeito '$0,50 acima de $0,50' corrigido)", () => {
  it("mostra as casas necessárias para se ver que passa do limite", () => {
    const r = avaliarLimites({ custoPrevistoUsd: 0.500001, execucoes: [], agora: AGORA });
    expect(r.permitido).toBe(false);
    if (!r.permitido) {
      expect(r.mensagem).toBe("Este pedido pode custar até $0,500001, acima do limite de $0,50 por execução. Nada foi gasto.");
    }
  });
  it("valores claramente acima mantêm o formato curto", () => {
    expect(formatarAcimaDoLimite(0.75, 0.5)).toBe("$0,75");
    expect(formatarAcimaDoLimite(0.504, 0.5)).toBe("$0,504");
    expect(formatarAcimaDoLimite(0.5, 0.5)).toBe("$0,50");
  });
});
