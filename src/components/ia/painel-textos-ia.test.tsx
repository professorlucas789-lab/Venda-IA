import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { atualidadeDosTextos, PainelTextosIA, type PropsPainel } from "@/components/ia/painel-textos-ia";
import { grupoComCorrecoes, PARECER_REPROVADO, PREVISAO, versao } from "@/lib/ia/copy/dados-interface-teste";
import { MENSAGEM_LIMITE_CORRECOES } from "@/lib/ia/copy/interface";

// 1B4: o painel renderizado (HTML do servidor), sem rede. O fluxo no browser testa-se na 1B6.

/** As versões das fixtures nascem às 10:00 de 21/12/2026. */
const ANTES = "2026-12-20T09:00:00.000000+00:00";
const DEPOIS = "2026-12-22T09:00:00.000000+00:00";
const nada = () => {};
const ACOES = { gerar: nada, decidir: nada, interromper: nada, recarregar: nada };
const IA = { disponivel: true as const, modo: "real" as const };

function html(extra: Partial<PropsPainel> = {}) {
  return renderToStaticMarkup(
    <PainelTextosIA estado="pronto" versoes={[]} ofertaAtualizadaEm={ANTES} previsao={PREVISAO} ia={IA} ocupado={null} erro={null} acoes={ACOES} {...extra} />
  );
}

const tem = (h: string, testid: string) => h.includes(`data-testid="${testid}"`);
/** O botão com o data-testid está desativado? */
const desativado = (h: string, testid: string) => new RegExp(`<button[^>]*data-testid="${testid}"[^>]*disabled=""`).test(h) || new RegExp(`<button[^>]*disabled=""[^>]*data-testid="${testid}"`).test(h);

describe("1B4.1 — T13: resumo e botão principal", () => {
  it("um botão 'Gerar textos (≈ $0,09)' com o máximo autorizado", () => {
    const h = html();
    expect(h).toContain("Gerar textos (≈ $0,09)");
    expect(h).toContain("Máximo autorizado: $0,41 por geração");
    expect(desativado(h, "ia-gerar")).toBe(false);
    expect(h.match(/data-testid="ia-gerar"/g)).toHaveLength(1);
  });

  it("avisos visíveis e não bloqueiam", () => {
    const h = html({ previsao: { ...PREVISAO, avisos: ["Suplemento: as regras da Meta são mais rigorosas."] } });
    expect(tem(h, "ia-avisos")).toBe(true);
    expect(h).toContain("Suplemento: as regras da Meta são mais rigorosas.");
    expect(desativado(h, "ia-gerar")).toBe(false);
  });

  it("prejuízo: bloqueio visível, botão desativado, sem máximo", () => {
    const h = html({ previsao: { ...PREVISAO, bloqueio: "Esta oferta dá prejuízo." } });
    expect(tem(h, "ia-bloqueio")).toBe(true);
    expect(desativado(h, "ia-gerar")).toBe(true);
    expect(tem(h, "ia-maximo")).toBe(false);
  });

  it("IA simulada assinalada", () => {
    expect(tem(html({ ia: { disponivel: true, modo: "simulado" } }), "ia-simulada")).toBe(true);
    expect(tem(html(), "ia-simulada")).toBe(false);
  });
});

describe("1B4.2 — T5: botões por estado", () => {
  it("aguarda_aprovacao: Aprovar, Pedir correção e Rejeitar; conteúdo e parecer visíveis", () => {
    const h = html({ versoes: [versao()] });
    for (const id of ["ia-aprovar", "ia-corrigir", "ia-rejeitar", "ia-conteudo", "ia-parecer"]) expect(tem(h, id)).toBe(true);
    expect(tem(h, "ia-gerar")).toBe(false);
  });

  it("corrigir (Revisor reprovou): sem Aprovar; motivos e Gerar correção visíveis", () => {
    const h = html({ versoes: [versao({ estado: "corrigir", parecer: PARECER_REPROVADO })] });
    expect(tem(h, "ia-aprovar")).toBe(false);
    expect(tem(h, "ia-gerar-correcao")).toBe(true);
    expect(h).toContain("O Revisor encontrou problemas");
    expect(h).toContain("Gerar correção (≈ $0,09)");
  });

  it.each(["aprovado", "rejeitado"] as const)("%s: sem botões na versão", (estado) => {
    const h = html({ versoes: [versao({ estado })] });
    for (const id of ["ia-aprovar", "ia-corrigir", "ia-rejeitar", "ia-gerar-correcao", "ia-nova-tentativa", "ia-interromper"]) expect(tem(h, id)).toBe(false);
    expect(h).toContain("Gerar textos novos");
  });

  it("em curso: só Interromper", () => {
    const h = html({ versoes: [versao({ estado: "em_revisao", parecer: null })] });
    expect(tem(h, "ia-interromper")).toBe(true);
    expect(tem(h, "ia-aprovar")).toBe(false);
    expect(h).toContain("O Revisor está a verificar");
  });

  it("rejeitar sem motivo: o botão de confirmar fica desativado", () => {
    const h = html({ versoes: [versao()], formularioInicial: "rejeitar" });
    expect(tem(h, "ia-form-rejeitar")).toBe(true);
    expect(/<button type="submit" disabled=""/.test(h)).toBe(true);
    expect(h).toContain("Escreva o motivo para continuar.");
  });

  it("corrigir sem comentário: confirmar desativado; caixa 'Lembrar' presente", () => {
    const h = html({ versoes: [versao()], formularioInicial: "corrigir" });
    expect(/<button type="submit" disabled=""/.test(h)).toBe(true);
    expect(h).toContain("Lembrar isto nas próximas gerações");
  });

  it("durante um pedido, os botões ficam desativados (evita duplo clique)", () => {
    const h = html({ versoes: [versao()], ocupado: "decidir" });
    expect(desativado(h, "ia-aprovar")).toBe(true);
  });
});

describe("1B4.3 — limite de correções", () => {
  it("com 3 correções aparece a mensagem e não há Pedir correção", () => {
    const h = html({ versoes: grupoComCorrecoes(3, "aguarda_aprovacao") });
    expect(h).toContain(MENSAGEM_LIMITE_CORRECOES);
    expect(tem(h, "ia-corrigir")).toBe(false);
    expect(tem(h, "ia-aprovar")).toBe(true);
    expect(tem(h, "ia-historico")).toBe(true);
  });
});

describe("1B4.5 — erros com ação, nunca em silêncio", () => {
  it("erro de uma ação: alerta com mensagem e ação", () => {
    const h = html({ erro: { codigo: "limite_do_vendaflow", mensagem: "Limite diário atingido.", acao: "Volte amanhã." } });
    expect(h).toContain('role="alert"');
    expect(h).toContain("Limite diário atingido.");
    expect(h).toContain("Volte amanhã.");
  });

  it("erro ao carregar: alerta com 'Tentar de novo'", () => {
    const h = html({ estado: "erro", erro: { codigo: "sem_rede", mensagem: "Sem ligação ao VendaFlow.", acao: "Verifique a internet e tente de novo." } });
    expect(h).toContain("Sem ligação ao VendaFlow.");
    expect(h).toContain("Tentar de novo");
  });

  it("IA indisponível: motivo e o que fazer junto do botão", () => {
    const h = html({ ia: { disponivel: false, motivo: "A chave da IA ainda não está configurada.", acao: "Veja o passo 1 na página Assistente de IA." } });
    expect(desativado(h, "ia-gerar")).toBe(true);
    expect(h).toContain("A chave da IA ainda não está configurada. Veja o passo 1 na página Assistente de IA.");
  });

  it("versão falhada: motivo visível e Tentar de novo", () => {
    const h = html({ versoes: [versao({ estado: "falhou", conteudo: null, parecer: null, motivoFalha: "interrompido pelo utilizador" })] });
    expect(h).toContain("interrompido pelo utilizador");
    expect(h).toContain("Tentar de novo (≈ $0,09)");
  });
});

describe("D33: textos gerados antes da última gravação da oferta", () => {
  const AVISO = "Este texto pode estar desatualizado. Reveja as condições comerciais antes de o utilizar.";

  it("oferta sem gravações posteriores: sem aviso, e a interface não afirma que o texto está atual", () => {
    const h = html({ versoes: [versao()], ofertaAtualizadaEm: ANTES });
    expect(h).not.toContain(AVISO);
    expect(h).not.toMatch(/texto (está )?atual|continua válido/i);
  });

  it.each(["aguarda_aprovacao", "corrigir", "aprovado"] as const)("oferta gravada depois, versão %s: aviso visível", (estado) => {
    const h = html({ versoes: [versao({ estado })], ofertaAtualizadaEm: DEPOIS });
    expect(tem(h, "ia-oferta-alterada")).toBe(true);
    expect(h).toContain(AVISO);
    // Antes dos textos, para ser lido antes de copiar.
    expect(h.indexOf(AVISO)).toBeLessThan(h.indexOf('data-testid="ia-conteudo"'));
  });

  it("versão aprovada: diz que a aprovação não confirma as condições atuais, sem mudar o estado gravado", () => {
    const h = html({ versoes: [versao({ estado: "aprovado" })], ofertaAtualizadaEm: DEPOIS });
    expect(h).toContain("A aprovação destes textos não confirma as condições atuais da oferta.");
    expect(h).toMatch(/data-testid="ia-estado"[^>]*>Aprovado</);
    expect(html({ versoes: [versao()], ofertaAtualizadaEm: DEPOIS })).not.toContain("A aprovação destes textos");
  });

  it.each([null, "", "data inválida"])("data da oferta em falta ou inválida (%j): estado desconhecido, com aviso", (data) => {
    const h = html({ versoes: [versao()], ofertaAtualizadaEm: data });
    expect(tem(h, "ia-atualidade-desconhecida")).toBe(true);
    expect(tem(h, "ia-oferta-alterada")).toBe(false);
    expect(h).toContain(AVISO);
  });

  it("data da versão em falta: também é desconhecido", () => {
    expect(atualidadeDosTextos("", ANTES)).toBe("desconhecida");
  });

  it("A → B → A: a data só avança, por isso repor o valor original não retira o aviso", () => {
    const gerado = "2026-12-21T10:00:00.000000+00:00";
    const gravacoes = [ANTES, "2026-12-21T11:00:00.000000+00:00", "2026-12-21T12:00:00.000000+00:00"]; // A, B, A
    expect(gravacoes.map((g) => atualidadeDosTextos(gerado, g))).toEqual(["sem_alteracao_registada", "oferta_alterada", "oferta_alterada"]);
  });

  it("uma versão gerada depois da alteração não herda o aviso", () => {
    const nova = versao({ criadoEm: "2026-12-23T10:00:00Z" });
    expect(html({ versoes: [nova], ofertaAtualizadaEm: DEPOIS })).not.toContain(AVISO);
  });

  it("no mesmo instante, avisa (na dúvida, o lado seguro)", () => {
    expect(atualidadeDosTextos("2026-12-21T10:00:00Z", "2026-12-21T10:00:00.000000+00:00")).toBe("oferta_alterada");
  });

  it("sem textos utilizáveis (a gerar, falhada ou rejeitada): sem aviso", () => {
    const casos = [
      versao({ estado: "em_revisao" }),
      versao({ estado: "falhou", conteudo: null, parecer: null }),
      versao({ estado: "rejeitado" })
    ];
    for (const v of casos) expect(html({ versoes: [v], ofertaAtualizadaEm: DEPOIS })).not.toContain(AVISO);
  });

  it("só avisa: textos, histórico e botões ficam como estavam (sem prova de alteração material, não bloqueia)", () => {
    const h = html({ versoes: grupoComCorrecoes(1, "aguarda_aprovacao"), ofertaAtualizadaEm: DEPOIS });
    for (const id of ["ia-conteudo", "ia-historico", "ia-aprovar", "ia-corrigir", "ia-rejeitar"]) expect(tem(h, id)).toBe(true);
    expect(desativado(h, "ia-aprovar")).toBe(false);
  });
});
