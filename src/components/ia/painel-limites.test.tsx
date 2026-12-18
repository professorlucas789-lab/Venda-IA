import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PainelLimites } from "@/components/ia/painel-limites";
import { LIMITES_USD, gastosAtuais, type ExecucaoParaLimite } from "@/lib/ia/limites";

// Critério B8: o painel mostra os valores calculados por limites.ts a partir das mesmas linhas
// de `execucoes`, separando "gasto estimado" de "reservado agora" (contrato de integridade, 3.1).

const AGORA = new Date("2026-12-15T11:00:00Z");
const linhas: ExecucaoParaLimite[] = [
  { estado: "concluida", custoEstimadoUsd: 1.25, custoPrevistoUsd: 0.5, criadoEm: "2026-12-15T09:00:00Z" },
  { estado: "em_curso", custoEstimadoUsd: 0, custoPrevistoUsd: 0.3, criadoEm: "2026-12-15T10:58:00Z" },
  { estado: "pendente", custoEstimadoUsd: 0, custoPrevistoUsd: 0.2, criadoEm: "2026-12-15T10:59:00Z" },
  { estado: "por_reconciliar", custoEstimadoUsd: 0, custoPrevistoUsd: 0.5, criadoEm: "2026-12-15T08:00:00Z" },
  { estado: "pendente", custoEstimadoUsd: 0, custoPrevistoUsd: 0.5, criadoEm: "2026-12-15T10:00:00Z" },
  { estado: "bloqueada_por_limite", custoEstimadoUsd: 0, custoPrevistoUsd: 0.5, criadoEm: "2026-12-15T10:30:00Z" },
  { estado: "concluida", custoEstimadoUsd: 2, custoPrevistoUsd: 0.5, criadoEm: "2026-12-10T10:00:00Z" }
];

function texto(html: string, testid: string): string {
  const m = html.match(new RegExp(`data-testid="${testid}">([^<]*)<`));
  return m ? m[1] : "";
}

describe("PainelLimites", () => {
  const gastos = gastosAtuais(linhas, AGORA);
  const html = renderToStaticMarkup(<PainelLimites gastos={gastos} limites={LIMITES_USD} ambito="global" meuGastoMesUsd={1.5} />);

  it("os valores vêm de gastosAtuais (as mesmas linhas)", () => {
    expect(gastos).toMatchObject({ gastoDiaUsd: 1.75, reservadoDiaUsd: 0.5, gastoMesUsd: 3.75, reservadoMesUsd: 0.5 });
  });
  it("mostra gasto estimado e reservado agora separados, no dia e no mês", () => {
    expect(texto(html, "limite-dia-gasto")).toBe("$1,75");
    expect(texto(html, "limite-dia-reservado")).toBe("$0,50");
    expect(texto(html, "limite-mes-gasto")).toBe("$3,75");
    expect(texto(html, "limite-mes-reservado")).toBe("$0,50");
    expect(html).toContain("$2,25 de $5,00");
    expect(html).toContain("$4,25 de $30,00");
  });
  it("nunca usa a palavra 'faturado'", () => {
    expect(html.toLowerCase()).not.toContain("faturado");
  });
  it("mostra o limite por execução e o gasto do utilizador", () => {
    expect(html).toContain("no máximo $0,50");
    expect(html).toContain("O seu gasto estimado este mês: $1,50");
  });
  it("sem gasto global, diz que mostra só as execuções do utilizador", () => {
    const h = renderToStaticMarkup(<PainelLimites gastos={gastos} limites={LIMITES_USD} ambito="utilizador" meuGastoMesUsd={0} />);
    expect(h).toContain("Mostra só as suas execuções");
  });
});
