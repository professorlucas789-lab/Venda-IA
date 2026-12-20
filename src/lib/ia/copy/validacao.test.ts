import { describe, expect, it } from "vitest";
import {
  interpretarRespostaCopy,
  interpretarRespostaRevisor,
  montarParecer,
  MOTIVO_CORTADA,
  MOTIVO_JSON,
  MOTIVO_RECUSA,
  validarConteudoCopy,
  validarParecerRevisor
} from "@/lib/ia/copy/validacao";
import type { ConteudoCopy, RegrasParecer } from "@/lib/ia/copy/esquemas";

function conteudo(extra: Partial<ConteudoCopy> = {}): ConteudoCopy {
  return {
    versaoEsquema: 1,
    headlines: ["Headline um", "Headline dois", "Headline três"],
    anuncioCurto: "Anúncio curto.",
    anuncioLongo: "Anúncio longo com mais detalhe.",
    mensagemWhatsapp: "Olá, quero saber mais.",
    objecoes: [
      { objecao: "É caro", resposta: "Resposta 1" },
      { objecao: "Demora", resposta: "Resposta 2" },
      { objecao: "Funciona?", resposta: "Resposta 3" }
    ],
    ...extra
  };
}

function resposta(obj: unknown, stopReason: string | null = "end_turn") {
  return { stopReason, texto: typeof obj === "string" ? obj : JSON.stringify(obj) };
}

const { versaoEsquema: _v, ...semVersao } = conteudo();
void _v;

describe("T1 — resposta válida", () => {
  it("aceita 3 headlines e 3 objeções", () => {
    const r = interpretarRespostaCopy(resposta(semVersao));
    expect(r).toEqual({ ok: true, valor: conteudo() });
  });

  it("aceita os máximos (5 headlines de 120, 8 objeções, textos no limite)", () => {
    const max = {
      headlines: Array.from({ length: 5 }, () => "h".repeat(120)),
      anuncioCurto: "c".repeat(300),
      anuncioLongo: "l".repeat(2200),
      mensagemWhatsapp: "w".repeat(500),
      objecoes: Array.from({ length: 8 }, () => ({ objecao: "o".repeat(200), resposta: "r".repeat(600) }))
    };
    expect(interpretarRespostaCopy(resposta(max)).ok).toBe(true);
  });

  it("conta caracteres e não unidades UTF-16 (emoji)", () => {
    const h = "😀".repeat(120);
    expect(validarConteudoCopy(conteudo({ headlines: [h, h, h] }))).toBeNull();
  });

  it("ignora campos extra vindos da IA", () => {
    const r = interpretarRespostaCopy(resposta({ ...semVersao, extra: "x" }));
    expect(r.ok && "extra" in r.valor).toBe(false);
  });
});

describe("T2 — resposta incompleta ou inválida (motivo em português)", () => {
  const casos: Array<[string, unknown, string]> = [
    ["faltam objeções", { ...semVersao, objecoes: undefined }, "objeções em falta"],
    ["2 objeções", { ...semVersao, objecoes: semVersao.objecoes.slice(0, 2) }, "são precisas 3 a 8 objeções (vieram 2)"],
    ["9 objeções", { ...semVersao, objecoes: Array(9).fill(semVersao.objecoes[0]) }, "são precisas 3 a 8 objeções (vieram 9)"],
    ["2 headlines", { ...semVersao, headlines: ["a", "b"] }, "são precisas 3 a 5 headlines (vieram 2)"],
    ["6 headlines", { ...semVersao, headlines: Array(6).fill("a") }, "são precisas 3 a 5 headlines (vieram 6)"],
    ["headline vazia", { ...semVersao, headlines: ["a", "  ", "c"] }, "headline vazia ou com mais de 120 caracteres"],
    ["headline só com quebra de linha", { ...semVersao, headlines: ["a", "\n\t", "c"] }, "headline vazia ou com mais de 120 caracteres"],
    ["headline com 121", { ...semVersao, headlines: ["a", "b", "x".repeat(121)] }, "headline vazia ou com mais de 120 caracteres"],
    ["anúncio curto com 301", { ...semVersao, anuncioCurto: "x".repeat(301) }, "anúncio curto vazio ou com mais de 300 caracteres"],
    ["anúncio longo vazio", { ...semVersao, anuncioLongo: "" }, "anúncio longo vazio ou com mais de 2200 caracteres"],
    ["anúncio longo com 2201", { ...semVersao, anuncioLongo: "x".repeat(2201) }, "anúncio longo vazio ou com mais de 2200 caracteres"],
    ["WhatsApp com 501", { ...semVersao, mensagemWhatsapp: "x".repeat(501) }, "mensagem de WhatsApp vazia ou com mais de 500 caracteres"],
    ["WhatsApp número", { ...semVersao, mensagemWhatsapp: 5 }, "mensagem de WhatsApp vazia ou com mais de 500 caracteres"],
    [
      "resposta da objeção com 601",
      { ...semVersao, objecoes: [...semVersao.objecoes.slice(0, 2), { objecao: "a", resposta: "x".repeat(601) }] },
      "objeção inválida (objeção 1–200 e resposta 1–600 caracteres)"
    ],
    [
      "objeção não é objeto",
      { ...semVersao, objecoes: [...semVersao.objecoes.slice(0, 2), "texto"] },
      "objeção inválida (objeção 1–200 e resposta 1–600 caracteres)"
    ],
    ["headlines não é lista", { ...semVersao, headlines: "a" }, "headlines em falta"]
  ];
  for (const [nome, obj, motivo] of casos) {
    it(nome, () => {
      expect(interpretarRespostaCopy(resposta(obj))).toEqual({ ok: false, motivo: `Textos inválidos: ${motivo}` });
    });
  }

  it("JSON inválido", () => {
    expect(interpretarRespostaCopy(resposta("{\"headlines\": ["))).toEqual({ ok: false, motivo: MOTIVO_JSON });
  });

  it("JSON que não é objeto", () => {
    expect(interpretarRespostaCopy(resposta("[1,2]"))).toEqual({
      ok: false,
      motivo: "Textos inválidos: conteúdo não é um objeto"
    });
  });

  it("stop_reason max_tokens (mesmo com JSON válido)", () => {
    expect(interpretarRespostaCopy(resposta(semVersao, "max_tokens"))).toEqual({ ok: false, motivo: MOTIVO_CORTADA });
  });

  it("stop_reason refusal", () => {
    expect(interpretarRespostaCopy(resposta("", "refusal"))).toEqual({ ok: false, motivo: MOTIVO_RECUSA });
  });

  it("outro stop_reason", () => {
    const r = interpretarRespostaCopy(resposta(semVersao, "pause_turn"));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.motivo).toContain("pause_turn");
  });
});

describe("validarConteudoCopy — mesmas mensagens que a base", () => {
  it("versão do esquema", () => {
    expect(validarConteudoCopy({ ...conteudo(), versaoEsquema: 2 })).toBe("versaoEsquema diferente de 1");
  });
  it("não é objeto", () => {
    expect(validarConteudoCopy(null)).toBe("conteúdo não é um objeto");
    expect(validarConteudoCopy([])).toBe("conteúdo não é um objeto");
  });
});

const regrasLimpas: RegrasParecer = { termosRisco: [], palavrasProibidasMarca: [], precosDivergentes: [] };
const regrasComFalha: RegrasParecer = {
  ...regrasLimpas,
  termosRisco: [{ campo: "anuncioCurto", encontrado: "cura", motivo: "m" }]
};
const iaAprovada = { resultado: "aprovado" as const, motivos: [] };
const iaReprovada = { resultado: "reprovado" as const, motivos: [{ campo: "anuncioCurto", trecho: "x", motivo: "y" }] };
const data = new Date("2026-12-21T10:00:00Z");

describe("montarParecer e validarParecerRevisor", () => {
  it("regras limpas + IA aprovada → aprovado e válido", () => {
    const p = montarParecer(regrasLimpas, iaAprovada, data);
    expect(p.resultado).toBe("aprovado");
    expect(p.revistoEm).toBe("2026-12-21T10:00:00.000Z");
    expect(validarParecerRevisor(p)).toBeNull();
  });
  it("regras com falha, sem IA → reprovado e válido", () => {
    const p = montarParecer(regrasComFalha, null, data);
    expect(p.resultado).toBe("reprovado");
    expect(validarParecerRevisor(p)).toBeNull();
  });
  it("regras limpas + IA reprovada → reprovado", () => {
    expect(montarParecer(regrasLimpas, iaReprovada, data).resultado).toBe("reprovado");
  });
  it("regras com falha + IA aprovada → reprovado", () => {
    expect(montarParecer(regrasComFalha, iaAprovada, data).resultado).toBe("reprovado");
  });
  it("recusa montar sem IA quando as regras passam", () => {
    expect(() => montarParecer(regrasLimpas, null, data)).toThrow();
  });

  const base = montarParecer(regrasLimpas, iaAprovada, data);
  const casos: Array<[string, unknown, string]> = [
    ["não é objeto", "x", "parecer não é um objeto"],
    ["versão", { ...base, versaoEsquema: 2 }, "versaoEsquema diferente de 1"],
    ["resultado", { ...base, resultado: "talvez" }, "resultado do parecer inválido"],
    ["revistoEm", { ...base, revistoEm: undefined }, "revistoEm em falta"],
    ["regras", { ...base, regras: { termosRisco: [] } }, "regras do parecer incompletas"],
    ["IA em falta com regras limpas", { ...base, ia: null }, "camada de IA em falta com as regras aprovadas"],
    ["aprovado sem IA", { ...base, regras: regrasComFalha, ia: null }, "parecer aprovado sem a camada de IA"],
    ["IA inválida", { ...base, ia: { resultado: "aprovado" } }, "camada de IA do parecer inválida"],
    ["aprovado com falhas", { ...base, regras: regrasComFalha }, "parecer aprovado com falhas nas regras ou na IA"],
    ["aprovado com IA reprovada", { ...base, ia: iaReprovada }, "parecer aprovado com falhas nas regras ou na IA"],
    ["reprovado sem falhas", { ...base, resultado: "reprovado" }, "parecer reprovado sem nenhuma falha"]
  ];
  for (const [nome, p, motivo] of casos) {
    it(`recusa: ${nome}`, () => expect(validarParecerRevisor(p)).toBe(motivo));
  }
});

describe("interpretarRespostaRevisor", () => {
  it("aprovado sem motivos", () => {
    expect(interpretarRespostaRevisor(resposta({ resultado: "aprovado", motivos: [] }))).toEqual({
      ok: true,
      valor: { resultado: "aprovado", motivos: [] }
    });
  });
  it("sugestão vazia é retirada", () => {
    const r = interpretarRespostaRevisor(
      resposta({ resultado: "reprovado", motivos: [{ campo: "anuncioCurto", trecho: "t", motivo: "m", sugestao: " " }] })
    );
    expect(r).toEqual({
      ok: true,
      valor: { resultado: "reprovado", motivos: [{ campo: "anuncioCurto", trecho: "t", motivo: "m" }] }
    });
  });
  it("reprovado sem motivos é inválido", () => {
    expect(interpretarRespostaRevisor(resposta({ resultado: "reprovado", motivos: [] })).ok).toBe(false);
  });
  it("resultado desconhecido é inválido", () => {
    expect(interpretarRespostaRevisor(resposta({ resultado: "ok", motivos: [] })).ok).toBe(false);
  });
  it("max_tokens e refusal", () => {
    expect(interpretarRespostaRevisor(resposta("", "max_tokens"))).toEqual({ ok: false, motivo: MOTIVO_CORTADA });
    expect(interpretarRespostaRevisor(resposta("", "refusal"))).toEqual({ ok: false, motivo: MOTIVO_RECUSA });
  });
  it("JSON inválido", () => {
    expect(interpretarRespostaRevisor(resposta("nada"))).toEqual({ ok: false, motivo: MOTIVO_JSON });
  });
});
