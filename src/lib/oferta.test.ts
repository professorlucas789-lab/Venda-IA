import { describe, expect, it } from "vitest";
import { calcularEconomiaOferta, textoParaRevisao, ultimoWhatsapp } from "@/lib/oferta";
import { produtoDeTeste } from "@/lib/teste-utils";

// Produto base: preço 15.000, custo 5.000, entrega 2.000, taxa 70%.
describe("calcularEconomiaOferta", () => {
  it("oferta de 1 unidade ao preço normal = análise do produto", () => {
    const e = calcularEconomiaOferta(produtoDeTeste(), { precoOferta: 15_000, quantidade: 1 });
    expect(e.custo).toBe(7_000);
    expect(e.margem).toBe(8_000);
    expect(e.cpaMaximo).toBe(5_600);
    expect(e.descontoPorUnidade).toBe(0);
    expect(e.alertas).toEqual([]);
  });

  it("kit 2 por 25.000: custo = 2 × 5.000 + UMA entrega", () => {
    const e = calcularEconomiaOferta(produtoDeTeste(), { precoOferta: 25_000, quantidade: 2 });
    expect(e.custo).toBe(12_000);
    expect(e.margem).toBe(13_000);
    expect(e.cpaMaximo).toBe(9_100);
    expect(e.precoPorUnidade).toBe(12_500);
    expect(e.descontoPorUnidade).toBeCloseTo(1 / 6);
  });

  it("preço que não cobre os custos bloqueia", () => {
    const e = calcularEconomiaOferta(produtoDeTeste(), { precoOferta: 11_000, quantidade: 2 });
    expect(e.margem).toBe(-1_000);
    expect(e.cpaMaximo).toBe(0);
    expect(e.alertas[0]).toMatchObject({ tipo: "bloqueio" });
  });

  it("CPA abaixo de 1.000 Kz avisa", () => {
    const e = calcularEconomiaOferta(produtoDeTeste(), { precoOferta: 8_000, quantidade: 1 });
    expect(e.cpaMaximo).toBe(700);
    expect(e.alertas.some((a) => a.tipo === "aviso" && a.mensagem.includes("CPA máximo"))).toBe(true);
  });

  it("unidade mais cara do que o preço normal avisa", () => {
    const e = calcularEconomiaOferta(produtoDeTeste(), { precoOferta: 32_000, quantidade: 2 });
    expect(e.descontoPorUnidade).toBeLessThan(0);
    expect(e.alertas.some((a) => a.mensagem.includes("mais cara"))).toBe(true);
  });

  it("infoproduto: comissão sobre o preço da oferta e quantidade ignorada", () => {
    const info = produtoDeTeste({ tipo: "infoproduto", custoProduto: undefined, custoEntrega: undefined, taxaEntregaEfetiva: undefined, comissaoPercent: 40, precoVenda: 20_000 });
    const e = calcularEconomiaOferta(info, { precoOferta: 15_000, quantidade: 3 });
    expect(e.margem).toBe(6_000);
    expect(e.cpaMaximo).toBe(6_000);
    expect(e.custo).toBe(9_000);
    expect(e.precoPorUnidade).toBe(15_000);
  });
});

describe("ultimoWhatsapp", () => {
  it("devolve o número da oferta criada mais recentemente", () => {
    expect(
      ultimoWhatsapp([
        { whatsapp: "244911111111", criadoEm: "2026-12-01T10:00:00.000Z" },
        { whatsapp: "244922222222", criadoEm: "2026-12-10T10:00:00.000Z" },
        { whatsapp: "244933333333", criadoEm: "2026-12-05T10:00:00.000Z" }
      ])
    ).toBe("244922222222");
  });

  it("sem ofertas devolve undefined", () => {
    expect(ultimoWhatsapp([])).toBeUndefined();
  });
});

describe("textoParaRevisao", () => {
  it("junta as partes preenchidas e ignora as vazias", () => {
    expect(textoParaRevisao(["a", undefined, "  ", "b"])).toBe("a\nb");
  });
});
