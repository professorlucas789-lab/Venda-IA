import { describe, expect, it } from "vitest";
import casos from "../../../supabase/verificacao/casos-fronteira.json";
import { validarConsumo } from "@/lib/ia/financeiro";
import { LIMITES_USD, avaliarLimites, inicioDoDiaLuanda, inicioDoMesLuanda, type EstadoExecucao, type ExecucaoParaLimite } from "@/lib/ia/limites";

// Paridade SQL ↔ TypeScript (contrato de integridade, 5.4; etapa B, critério 7).
// O MESMO ficheiro de casos é usado pelo script SQL da etapa C, com os mesmos resultados esperados.

type Linha = { estado: string; custo_estimado: number; custo_previsto: number; ancora: string; deslocamento_s: number };

const agora = new Date(casos.agora_ts);

function instante(ancora: string, deslocamentoS: number): string {
  const base =
    ancora === "agora" ? agora : ancora === "inicio_dia" ? inicioDoDiaLuanda(agora) : ancora === "inicio_mes" ? inicioDoMesLuanda(agora) : null;
  if (!base) throw new Error(`âncora desconhecida: ${ancora}`);
  return new Date(base.getTime() + deslocamentoS * 1000).toISOString();
}

function paraLimite(l: Linha): ExecucaoParaLimite {
  return { estado: l.estado as EstadoExecucao, custoEstimadoUsd: l.custo_estimado, custoPrevistoUsd: l.custo_previsto, criadoEm: instante(l.ancora, l.deslocamento_s) };
}

function numeroDoCaso(v: unknown): unknown {
  return v === "NaN" ? Number.NaN : v;
}

describe("ficheiro de casos partilhado", () => {
  it("usa os limites aprovados", () => {
    expect(casos.limites).toEqual({ por_execucao: LIMITES_USD.porExecucao, por_dia: LIMITES_USD.porDia, por_mes: LIMITES_USD.porMes });
  });
  it("tem F1 a F10 e F11", () => {
    const ids = casos.casos.map((c) => c.id.replace(/[a-d]$/, ""));
    for (const f of ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10"]) expect(ids).toContain(f);
    expect(casos.invalidos.length).toBeGreaterThanOrEqual(9);
  });
  it("F4 tem o texto corrigido (decide o limite por execução)", () => {
    const f4 = casos.casos.find((c) => c.id === "F4");
    expect(f4?.esperado).toEqual({ permitido: false, motivo: "execucao" });
    expect(f4?.descricao).toMatch(/POR EXECUÇÃO/);
  });
  it("as âncoras F7 e F8 caem nas fronteiras de Luanda", () => {
    expect(instante("inicio_dia", -1)).toBe("2026-12-14T22:59:59.000Z"); // 23:59:59 de ontem em Luanda
    expect(instante("inicio_mes", 1800)).toBe("2026-11-30T23:30:00.000Z"); // 23:30 UTC do último dia = 00:30 do dia 1
  });
});

describe("F1–F10 contra avaliarLimites", () => {
  it.each(casos.casos.map((c) => [c.id, c] as const))("%s", (_id, caso) => {
    const r = avaliarLimites({ custoPrevistoUsd: caso.reserva, execucoes: (caso.historico as Linha[]).map(paraLimite), agora });
    expect({ permitido: r.permitido, motivo: r.permitido ? null : r.motivo }).toEqual(caso.esperado);
  });
});

describe("F11: valores inválidos recusados", () => {
  const verificaveis = casos.invalidos.filter((c) => !("so_sql" in c && c.so_sql));
  it.each(verificaveis.map((c) => [c.id, c] as const))("%s", (_id, caso) => {
    const c = caso as Record<string, unknown>;
    if (c.operacao === "reservar") {
      expect(() => avaliarLimites({ custoPrevistoUsd: numeroDoCaso(c.reserva) as number, execucoes: [], agora })).toThrow(RangeError);
    } else {
      expect(() => validarConsumo(c.tokens_entrada, c.tokens_saida, numeroDoCaso(c.custo))).toThrow(RangeError);
    }
  });
});
