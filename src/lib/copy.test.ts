import { describe, expect, it } from "vitest";
import { gerarTextos } from "@/lib/copy";
import { detetarTermosRisco } from "@/lib/politicas-meta";
import { ofertaDeTeste, produtoDeTeste } from "@/lib/teste-utils";

const produto = produtoDeTeste({ nome: "Escova alisadora", publicoAlvo: "Mulheres em Luanda que querem cabelo liso" });

describe("gerarTextos", () => {
  it("gera pelo menos 3 headlines sem repetidas, começando pela do utilizador", () => {
    const { headlines } = gerarTextos(produto, ofertaDeTeste());
    expect(headlines.length).toBeGreaterThanOrEqual(3);
    expect(new Set(headlines).size).toBe(headlines.length);
    expect(headlines[0]).toBe("Acabe com o cabelo armado");
    expect(headlines.some((h) => h.includes("2 unidades por"))).toBe(true);
  });

  it("é determinístico", () => {
    expect(gerarTextos(produto, ofertaDeTeste())).toEqual(gerarTextos(produto, ofertaDeTeste()));
  });

  it("anúncio longo inclui bónus, garantia, preço e pagamento na entrega", () => {
    const { anuncioLongo, anuncioCurto } = gerarTextos(produto, ofertaDeTeste({ bonus: "Touca de cetim", garantia: "7 dias para trocar" }));
    expect(anuncioLongo).toContain("Bónus: Touca de cetim.");
    expect(anuncioLongo).toContain("Garantia: 7 dias para trocar.");
    expect(anuncioLongo).toMatch(/2 unidades por 25\s?000/);
    expect(anuncioLongo).toContain("pagamento só na entrega");
    expect(anuncioCurto.length).toBeLessThan(anuncioLongo.length);
  });

  it("sem pontuação dupla quando a promessa já termina em ponto", () => {
    const { anuncioCurto } = gerarTextos(produto, ofertaDeTeste({ promessa: "Cabelo liso em 5 minutos." }));
    expect(anuncioCurto).not.toContain("..");
  });

  it("ângulo muda a abertura", () => {
    const dor = gerarTextos(produto, ofertaDeTeste({ angulo: "dor" })).anuncioLongo;
    const desejo = gerarTextos(produto, ofertaDeTeste({ angulo: "desejo" })).anuncioLongo;
    expect(dor).not.toBe(desejo);
  });

  it("mensagem de WhatsApp: a do utilizador tem prioridade sobre a gerada", () => {
    expect(gerarTextos(produto, ofertaDeTeste()).mensagemWhatsapp).toContain("Escova alisadora");
    expect(gerarTextos(produto, ofertaDeTeste({ mensagemWhatsapp: "Quero o kit" })).mensagemWhatsapp).toBe("Quero o kit");
  });

  it("guião de objeções e infoproduto sem entrega física", () => {
    const info = produtoDeTeste({ tipo: "infoproduto", nome: "Curso de Excel", publicoAlvo: "Estudantes" });
    const t = gerarTextos(info, ofertaDeTeste({ quantidade: 3, pagamentoNaEntrega: true }));
    expect(t.guiaoObjecoes).toContain('❓ "É caro"');
    expect(t.anuncioLongo).toContain("Acesso imediato");
    expect(t.anuncioLongo).not.toContain("pagamento só na entrega");
    expect(t.anuncioLongo).not.toContain("3 unidades");
  });

  it("os modelos em si não introduzem termos de risco Meta", () => {
    const t = gerarTextos(produto, ofertaDeTeste({ angulo: "dor" }));
    const tudo = [...t.headlines, t.anuncioCurto, t.anuncioLongo, t.mensagemWhatsapp].join("\n");
    expect(detetarTermosRisco(tudo, "suplemento")).toEqual([]);
  });
});

describe("gerarTextos: sem promessas automáticas de entrega", () => {
  const PROMESSA_LOGISTICA =
    /entrega (muito )?(rápida|imediata|expressa|grátis|gratuita)|receb\p{L}* (hoje|amanhã|já)|no mesmo dia|\d+ ?(h|horas|dias)\b|todo o país|todas as províncias|frete/iu;
  const tudo = (t: ReturnType<typeof gerarTextos>) =>
    [...t.headlines, t.anuncioCurto, t.anuncioLongo, t.mensagemWhatsapp, t.guiaoObjecoes].join("\n");
  // Dados sem nenhuma referência à entrega: tudo o que aparecer sobre ela vem dos modelos.
  const oferta = (extra: Parameters<typeof ofertaDeTeste>[0] = {}) =>
    ofertaDeTeste({ promessa: "Cabelo liso em casa", bonus: undefined, garantia: undefined, objecoes: [], ...extra });

  describe.each(["fisico", "suplemento"] as const)("%s", (tipo) => {
    const p = produtoDeTeste({ tipo, nome: "Escova alisadora", publicoAlvo: "Mulheres em Luanda" });

    it.each([
      ["dor", true],
      ["dor", false],
      ["desejo", true],
      ["desejo", false]
    ] as const)("ângulo %s, pagamento na entrega %s: não promete rapidez, prazo, cobertura nem gratuitidade", (angulo, pagamentoNaEntrega) => {
      const t = tudo(gerarTextos(p, oferta({ angulo, pagamentoNaEntrega })));
      expect(t).not.toMatch(/entrega rápida/i);
      expect(t).not.toMatch(PROMESSA_LOGISTICA);
    });

    it("com pagamento na entrega marcado, continua a dizê-lo nos dois anúncios", () => {
      const t = gerarTextos(p, oferta({ pagamentoNaEntrega: true }));
      expect(t.anuncioCurto.split("\n")).toContain("Com pagamento só na entrega.");
      expect(t.anuncioLongo.split("\n")).toContain("🚚 Com pagamento só na entrega.");
    });

    it("sem pagamento na entrega, omite a linha sem deixar restos", () => {
      const t = gerarTextos(p, oferta({ pagamentoNaEntrega: false }));
      expect(tudo(t)).not.toMatch(/entrega|🚚|null|undefined/i);
      expect(t.anuncioCurto).not.toContain("\n\n\n");
      expect(t.anuncioLongo).not.toContain("\n\n\n");
      expect(t.anuncioCurto).toMatch(/25\s?000/);
      expect(t.anuncioLongo).toMatch(/25\s?000/);
      expect(t.anuncioCurto).toContain("Enviar mensagem");
      expect(t.anuncioLongo).toContain("WhatsApp");
    });
  });

  it("infoproduto: a linha de acesso fica igual", () => {
    const info = produtoDeTeste({ tipo: "infoproduto", nome: "Curso de Excel", publicoAlvo: "Estudantes" });
    const t = gerarTextos(info, oferta({ quantidade: 1 }));
    expect(t.anuncioCurto.split("\n")).toContain("Acesso imediato depois do pagamento.");
    expect(t.anuncioLongo.split("\n")).toContain("🚚 Acesso imediato depois do pagamento.");
  });

  it("o que o utilizador escreveu na oferta não é alterado", () => {
    const t = gerarTextos(produto, oferta({ headline: "Entrega rápida em Luanda" }));
    expect(t.headlines[0]).toBe("Entrega rápida em Luanda");
  });
});
