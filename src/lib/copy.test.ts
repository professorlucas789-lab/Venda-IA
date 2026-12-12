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
