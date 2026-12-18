import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it } from "vitest";
import { ChaveIAEmFaltaError, classificarErroIA, consumoDoErro, detalheTecnico, erroDoRegisto, mensagemDoRegisto } from "@/lib/ia/erros";

function erroApi(status: number, tipo: string, mensagem: string, codigo?: string) {
  const corpo = { type: "error", error: { type: tipo, message: mensagem, ...(codigo ? { details: { error_code: codigo } } : {}) } };
  return Anthropic.APIError.generate(status, corpo, undefined, new Headers({ "request-id": "req_teste" }));
}

describe("classificarErroIA", () => {
  it.each([
    [401, "authentication_error", "invalid x-api-key", undefined, "chave_invalida"],
    [402, "billing_error", "payment required", undefined, "sem_credito"],
    [400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API.", undefined, "sem_credito"],
    [429, "rate_limit_error", "spend limit", "enforced_spend_limit_reached", "limite_da_conta"],
    [403, "permission_error", "no access", undefined, "sem_permissao"],
    [429, "rate_limit_error", "too many requests", undefined, "demasiados_pedidos"],
    [529, "overloaded_error", "Overloaded", undefined, "sobrecarregado"],
    [504, "timeout_error", "gateway timeout", undefined, "tempo_esgotado"],
    [500, "api_error", "internal", undefined, "servico_indisponivel"]
  ])("HTTP %s (%s) → %s", (status, tipo, mensagem, codigo, esperado) => {
    expect(classificarErroIA(erroApi(status, tipo, mensagem, codigo)).codigo).toBe(esperado);
  });

  it("sem rede", () => {
    expect(classificarErroIA(new Anthropic.APIConnectionError({ message: "fetch failed" })).codigo).toBe("sem_rede");
  });
  it("tempo esgotado na ligação", () => {
    expect(classificarErroIA(new Anthropic.APIConnectionTimeoutError()).codigo).toBe("tempo_esgotado");
  });
  it("chave em falta no servidor", () => {
    const r = classificarErroIA(new ChaveIAEmFaltaError());
    expect(r.codigo).toBe("sem_chave");
    expect(r.tentarDeNovo).toBe(false);
  });
  it("erro qualquer → desconhecido, sem rebentar", () => {
    expect(classificarErroIA(new Error("x")).codigo).toBe("desconhecido");
    expect(classificarErroIA("texto").codigo).toBe("desconhecido");
    expect(classificarErroIA(undefined).codigo).toBe("desconhecido");
  });
  it("todas as mensagens estão em português e dizem o que fazer", () => {
    const r = classificarErroIA(erroApi(429, "rate_limit_error", "x"));
    expect(r.mensagem).toMatch(/pedidos/);
    expect(r.acao).toMatch(/tente de novo/i);
    expect(r.tentarDeNovo).toBe(true);
  });
});

describe("detalheTecnico", () => {
  it("inclui estado, tipo e request id", () => {
    const d = detalheTecnico(erroApi(529, "overloaded_error", "Overloaded"));
    expect(d).toContain("529");
    expect(d).toContain("overloaded_error");
    expect(d).toContain("request_id=req_teste");
  });
  it("nunca expõe uma chave", () => {
    expect(detalheTecnico(new Error("falhou com sk-ant-api03-ABC_def-123"))).not.toContain("sk-ant-api03");
  });
  it("corta a 500 caracteres", () => {
    expect(detalheTecnico(new Error("x".repeat(2000))).length).toBe(500);
  });
});

describe("mensagemDoRegisto", () => {
  it("falha gravada → frase simples com o que fazer", () => {
    expect(mensagemDoRegisto("falhou", "chave_invalida: 401 | authentication_error")).toBe(
      "A chave da IA foi recusada (inválida ou apagada). Crie uma chave nova em console.anthropic.com e substitua-a na Vercel."
    );
  });
  it("código desconhecido ou vazio → mensagem genérica", () => {
    expect(mensagemDoRegisto("falhou", "xpto: algo")).toContain("erro inesperado");
    expect(mensagemDoRegisto("falhou", null)).toContain("erro inesperado");
  });
  it("bloqueio por limite mostra a mensagem gravada", () => {
    expect(mensagemDoRegisto("bloqueada_por_limite", "Chegou ao limite de $5,00 de hoje")).toBe("Chegou ao limite de $5,00 de hoje");
  });
  it("concluída não tem problema; a meio pede para testar de novo", () => {
    expect(mensagemDoRegisto("concluida", null)).toBeNull();
    expect(mensagemDoRegisto("em_curso", null)).toContain("testar de novo");
  });
});

describe("consumoDoErro: a IA pode ter consumido tokens? (contrato de integridade, 3.8)", () => {
  it.each([
    [401, "authentication_error", "invalid x-api-key"],
    [402, "billing_error", "payment required"],
    [400, "invalid_request_error", "Your credit balance is too low to access the Anthropic API."],
    [403, "permission_error", "no access"],
    [429, "rate_limit_error", "too many requests"],
    [529, "overloaded_error", "Overloaded"]
  ])("HTTP %s → nao", (status, tipo, mensagem) => {
    expect(consumoDoErro(erroApi(status, tipo, mensagem))).toBe("nao");
  });
  it.each([
    [500, "api_error", "internal"],
    [504, "timeout_error", "gateway timeout"]
  ])("HTTP %s → desconhecido", (status, tipo, mensagem) => {
    expect(consumoDoErro(erroApi(status, tipo, mensagem))).toBe("desconhecido");
  });
  it("chave em falta → nao", () => {
    expect(consumoDoErro(new ChaveIAEmFaltaError())).toBe("nao");
  });
  it("sem rede antes do envio (endereço não resolvido, ligação recusada) → nao", () => {
    const dns = Object.assign(new Error("getaddrinfo ENOTFOUND api.anthropic.com"), { code: "ENOTFOUND" });
    expect(consumoDoErro(new Anthropic.APIConnectionError({ message: "fetch failed", cause: new TypeError("fetch failed", { cause: dns }) }))).toBe("nao");
    const recusada = Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    expect(consumoDoErro(new Anthropic.APIConnectionError({ message: "fetch failed", cause: recusada }))).toBe("nao");
  });
  it("rede cortada a meio → desconhecido", () => {
    const cortada = Object.assign(new Error("socket hang up"), { code: "ECONNRESET" });
    expect(consumoDoErro(new Anthropic.APIConnectionError({ message: "fetch failed", cause: cortada }))).toBe("desconhecido");
    expect(consumoDoErro(new Anthropic.APIConnectionError({ message: "fetch failed" }))).toBe("desconhecido");
  });
  it("tempo esgotado → desconhecido", () => {
    expect(consumoDoErro(new Anthropic.APIConnectionTimeoutError())).toBe("desconhecido");
  });
  it("erro inesperado → desconhecido (na dúvida, assume consumo)", () => {
    expect(consumoDoErro(new Error("x"))).toBe("desconhecido");
    expect(consumoDoErro(undefined)).toBe("desconhecido");
  });
});

describe("mensagens dos estados novos", () => {
  it("por_reconciliar explica que conta a reserva", () => {
    expect(mensagemDoRegisto("por_reconciliar", null)).toMatch(/por confirmar/);
  });
  it("erroDoRegisto com código desconhecido → desconhecido", () => {
    expect(erroDoRegisto("xpto: detalhe").codigo).toBe("desconhecido");
    expect(erroDoRegisto("chave_invalida: 401").codigo).toBe("chave_invalida");
    expect(erroDoRegisto(null).codigo).toBe("desconhecido");
  });
});
