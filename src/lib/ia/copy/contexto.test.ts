import { describe, expect, it } from "vitest";
import {
  CONTEXTO_PADRAO,
  ContextoNaoSuportadoError,
  descreverContexto,
  formatarMoeda,
  MENSAGEM_CONTEXTO_NAO_SUPORTADO,
  validarContexto
} from "@/lib/ia/copy/contexto";
import { instrucoesCopywriter } from "@/lib/ia/copy/instrucoes";

describe("T12 — contexto de mercado", () => {
  it("o padrão é AO / pt-AO / AOA", () => {
    expect(CONTEXTO_PADRAO).toEqual({ mercado: "AO", idioma: "pt-AO", moeda: "AOA" });
    expect(Object.isFrozen(CONTEXTO_PADRAO)).toBe(true);
  });

  it("aceita o contexto suportado", () => {
    expect(validarContexto({ mercado: "AO", idioma: "pt-AO", moeda: "AOA" })).toEqual({
      ok: true,
      contexto: CONTEXTO_PADRAO
    });
  });

  it.each([
    ["outro país", { mercado: "PT", idioma: "pt-AO", moeda: "AOA" }],
    ["outra língua", { mercado: "AO", idioma: "pt-PT", moeda: "AOA" }],
    ["outra moeda", { mercado: "AO", idioma: "pt-AO", moeda: "USD" }],
    ["campo em falta", { mercado: "AO", idioma: "pt-AO" }],
    ["minúsculas", { mercado: "ao", idioma: "pt-ao", moeda: "aoa" }],
    ["nulo", null],
    ["texto", "AO"]
  ])("recusa %s com a mensagem do contrato", (_nome, c) => {
    expect(validarContexto(c)).toEqual({ ok: false, motivo: "Por agora só Angola (pt-AO, Kz)." });
  });

  it("descrever e formatar recusam outro contexto", () => {
    const outro = { mercado: "BR", idioma: "pt-BR", moeda: "BRL" };
    expect(() => descreverContexto(outro)).toThrow(ContextoNaoSuportadoError);
    expect(() => formatarMoeda(10, outro)).toThrow(MENSAGEM_CONTEXTO_NAO_SUPORTADO);
  });

  it("formata com Intl.NumberFormat(idioma, moeda)", () => {
    const esperado = new Intl.NumberFormat("pt-AO", {
      style: "currency",
      currency: "AOA",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2
    })
      .format(12500)
      .replace(/[\u00a0\u202f]/g, " ")
      .trim();
    expect(formatarMoeda(12500, CONTEXTO_PADRAO)).toBe(esperado);
    expect(formatarMoeda(12500, CONTEXTO_PADRAO)).toBe("12 500 Kz");
    expect(formatarMoeda(3333.33, CONTEXTO_PADRAO)).toBe("3 333,33 Kz");
  });

  it("formatarMoeda recusa valores não finitos", () => {
    expect(() => formatarMoeda(Number.NaN, CONTEXTO_PADRAO)).toThrow(RangeError);
  });

  it("as instruções seguem o contexto recebido (língua e moeda vêm da configuração)", () => {
    const d = descreverContexto(CONTEXTO_PADRAO);
    const i = instrucoesCopywriter({
      produto: {
        nome: "Produto",
        tipo: "fisico",
        nicho: "casa",
        promessaPrincipal: "p",
        publicoAlvo: "a"
      },
      oferta: {
        nome: "Kit",
        angulo: "dor",
        headline: "h",
        promessa: "p",
        precoOferta: 25000,
        quantidade: 2,
        pagamentoNaEntrega: true,
        objecoes: []
      },
      marca: null,
      preferencias: [],
      contexto: CONTEXTO_PADRAO
    });
    expect(i.sistema).toContain(d.lingua);
    expect(i.sistema).toContain(d.pais);
    expect(i.sistema).toContain("25 000 Kz ou 12 500 Kz");
    expect(() =>
      instrucoesCopywriter({
        ...({} as Parameters<typeof instrucoesCopywriter>[0]),
        contexto: { mercado: "AO", idioma: "pt-AO", moeda: "USD" }
      })
    ).toThrow(MENSAGEM_CONTEXTO_NAO_SUPORTADO);
  });
});
