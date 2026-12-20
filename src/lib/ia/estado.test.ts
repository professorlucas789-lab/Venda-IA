import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import { lerEstadoIA } from "@/lib/ia/estado";

// Correção B.2a: o service_role não tem SELECT nas tabelas (contrato, 6.5). Se a leitura do gasto
// global for recusada, o painel mostra só as execuções do utilizador em vez de falhar a página.

const AGORA = new Date("2026-12-15T11:00:00Z");

/** Cliente simulado: qualquer cadeia de consulta devolve `resultado` (lista ou erro). */
function clienteSimulado(linhas: unknown[] | null, erro: { message: string; code?: string } | null = null): SupabaseClient {
  const resposta = { data: linhas, error: erro };
  const consulta: Record<string, unknown> = {};
  for (const m of ["select", "gte", "eq", "order", "limit"]) consulta[m] = () => consulta;
  consulta.maybeSingle = async () => ({ data: linhas && linhas.length > 0 ? linhas[0] : null, error: erro });
  consulta.then = (ok: (v: unknown) => unknown, falha?: (e: unknown) => unknown) => Promise.resolve(resposta).then(ok, falha);
  return { from: () => consulta } as unknown as SupabaseClient;
}

const minhas = [
  {
    id: "a",
    agente: "sistema",
    tipo: "teste_ligacao",
    estado: "concluida",
    modelo: "claude-opus-5-5",
    tokens_entrada: 30,
    tokens_saida: 9,
    custo_previsto_usd: "0.015640",
    custo_estimado_usd: "0.250000",
    origem_custo: "tokens_reportados",
    erro: null,
    criado_em: "2026-12-15T09:00:00Z",
    concluido_em: "2026-12-15T09:00:02Z"
  }
];

describe("lerEstadoIA", () => {
  it("leitura global recusada (42501): usa só as execuções do utilizador e não falha", async () => {
    const registos: string[] = [];
    const admin = clienteSimulado(null, { message: "permission denied for table execucoes", code: "42501" });
    const estado = await lerEstadoIA(clienteSimulado(minhas), AGORA, { admin, registar: (m) => registos.push(m) });
    expect(estado.ambito).toBe("utilizador");
    expect(estado.gastos.gastoDiaUsd).toBe(0.25);
    expect(estado.meuGastoMesUsd).toBe(0.25);
    expect(registos.join(" ")).toMatch(/gasto global indisponível/);
  });
  it("sem registo injetado: a recusa vai para console.warn, nunca para console.error", async () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const erro = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const admin = clienteSimulado(null, { message: "permission denied for table execucoes", code: "42501" });
      const estado = await lerEstadoIA(clienteSimulado(minhas), AGORA, { admin });
      expect(estado.ambito).toBe("utilizador");
      expect(aviso).toHaveBeenCalledWith(expect.stringMatching(/gasto global indisponível/));
      expect(erro).not.toHaveBeenCalled();
    } finally {
      aviso.mockRestore();
      erro.mockRestore();
    }
  });
  it("leitura global possível: usa o global", async () => {
    const admin = clienteSimulado([
      { estado: "concluida", custo_previsto_usd: 0, custo_estimado_usd: "1.000000", criado_em: "2026-12-15T09:00:00Z" },
      { estado: "concluida", custo_previsto_usd: 0, custo_estimado_usd: "0.250000", criado_em: "2026-12-15T09:00:00Z" }
    ]);
    const estado = await lerEstadoIA(clienteSimulado(minhas), AGORA, { admin, registar: () => undefined });
    expect(estado.ambito).toBe("global");
    expect(estado.gastos.gastoDiaUsd).toBe(1.25);
    expect(estado.meuGastoMesUsd).toBe(0.25);
  });
  it("sem cliente de administração: âmbito do utilizador, sem tentar ler o global", async () => {
    const estado = await lerEstadoIA(clienteSimulado(minhas), AGORA, { admin: null });
    expect(estado.ambito).toBe("utilizador");
    expect(estado.ultimoTeste).toMatchObject({ estado: "concluida", custoUsd: 0.25, problema: null });
  });
  it("falha na leitura das execuções do próprio utilizador continua a ser um erro (a página avisa)", async () => {
    await expect(lerEstadoIA(clienteSimulado(null, { message: "rede" }), AGORA, { admin: null })).rejects.toThrow(/Não foi possível ler/);
  });
});
