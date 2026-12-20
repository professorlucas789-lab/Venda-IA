import { beforeEach, describe, expect, it, vi } from "vitest";

// 1B3.1: sem sessão, as 4 rotas novas respondem 401 e não tocam na base, na chave secreta nem na IA.
// (A camada anterior, o proxy, também devolve 401 nas rotas /api/*: src/proxy.ts.)

const chamadas = vi.hoisted(() => ({ deps: 0, gerar: 0, listar: 0, versao: 0, decisao: 0, falha: 0, admin: 0 }));

vi.mock("@/lib/supabase/servidor", () => ({
  clienteSupabaseServidor: async () => ({}),
  utilizadorAutenticado: async () => null
}));
vi.mock("@/lib/ia/copy/servidor", () => ({
  dependenciasGeracao: () => { chamadas.deps++; return { ok: false, motivo: "x" }; },
  disponibilidadeIA: () => { chamadas.deps++; return { disponivel: false, motivo: "x", acao: "x" }; }
}));
vi.mock("@/lib/ia/copy/geracao", async (original) => ({
  ...(await original<typeof import("@/lib/ia/copy/geracao")>()),
  gerarCopy: async () => { chamadas.gerar++; return { ok: false }; },
  previsaoGeracao: () => { chamadas.gerar++; return null; }
}));
vi.mock("@/lib/ia/copy/leitura", () => ({
  listarVersoes: async () => { chamadas.listar++; return []; },
  carregarDados: async () => { chamadas.listar++; return null; },
  versaoPorId: async () => { chamadas.versao++; return null; }
}));
vi.mock("@/lib/ia/copy/decisao", () => ({ executarDecisao: async () => { chamadas.decisao++; return { ok: false }; } }));
vi.mock("@/lib/ia/copy/escrita", async (original) => ({
  ...(await original<typeof import("@/lib/ia/copy/escrita")>()),
  marcarFalha: async () => { chamadas.falha++; }
}));
vi.mock("@/lib/supabase/admin", () => ({
  adminConfigurado: () => { chamadas.admin++; return true; },
  clienteSupabaseAdmin: () => { chamadas.admin++; return {}; }
}));

const ID = "55555555-5555-4555-8555-555555555555";
const CHAVE = "33333333-3333-4333-8333-333333333333";
const corpo = (c: unknown) => ({ method: "POST", body: JSON.stringify(c), headers: { "content-type": "application/json" } });
const params = { params: Promise.resolve({ id: ID }) };

async function erro(r: Response) {
  expect(r.status).toBe(401);
  expect(await r.json()).toMatchObject({ ok: false, erro: { codigo: "sem_sessao" } });
}

describe("rotas da geração sem sessão (1B3.1)", () => {
  beforeEach(() => { for (const k of Object.keys(chamadas) as (keyof typeof chamadas)[]) chamadas[k] = 0; });

  it("POST /api/ia/copy → 401", async () => {
    const { POST } = await import("@/app/api/ia/copy/route");
    await erro(await POST(new Request("http://x/api/ia/copy", corpo({ oferta_id: "o1", chave_idempotencia: CHAVE }))));
  });

  it("GET /api/entregaveis → 401", async () => {
    const { GET } = await import("@/app/api/entregaveis/route");
    await erro(await GET(new Request("http://x/api/entregaveis?ofertaId=o1")));
  });

  it("POST /api/entregaveis/[id]/decisao → 401", async () => {
    const { POST } = await import("@/app/api/entregaveis/[id]/decisao/route");
    await erro(await POST(new Request(`http://x/api/entregaveis/${ID}/decisao`, corpo({ decisao: "corrigir", comentario: "x", chave_idempotencia: CHAVE })), params));
  });

  it("POST /api/entregaveis/[id]/interromper → 401", async () => {
    const { POST } = await import("@/app/api/entregaveis/[id]/interromper/route");
    await erro(await POST(new Request(`http://x/api/entregaveis/${ID}/interromper`, { method: "POST" }), params));
  });

  it("nenhuma das rotas chegou à base, à chave secreta ou à IA", async () => {
    const copy = await import("@/app/api/ia/copy/route");
    const lista = await import("@/app/api/entregaveis/route");
    const decisao = await import("@/app/api/entregaveis/[id]/decisao/route");
    const interromper = await import("@/app/api/entregaveis/[id]/interromper/route");
    await copy.POST(new Request("http://x", corpo({ oferta_id: "o1", chave_idempotencia: CHAVE })));
    await lista.GET(new Request("http://x/?ofertaId=o1"));
    await decisao.POST(new Request("http://x", corpo({ decisao: "aprovar", chave_idempotencia: CHAVE })), params);
    await interromper.POST(new Request("http://x", { method: "POST" }), params);
    expect(chamadas).toEqual({ deps: 0, gerar: 0, listar: 0, versao: 0, decisao: 0, falha: 0, admin: 0 });
  });
});
