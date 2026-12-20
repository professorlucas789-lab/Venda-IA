import { describe, expect, it } from "vitest";
import { grupoComCorrecoes, PARECER_REPROVADO, PREVISAO, versao } from "@/lib/ia/copy/dados-interface-teste";
import {
  acoesDaVersao,
  botaoGerar,
  erroDaResposta,
  grupoAtual,
  MENSAGEM_LIMITE_CORRECOES,
  MENSAGEM_LIMITE_TENTATIVAS,
  motivosDoParecer,
  textoObjecoes
} from "@/lib/ia/copy/interface";
import { CONTEUDO } from "@/lib/ia/copy/dados-interface-teste";

const IA = { disponivel: true as const, modo: "real" as const };
const acoes = (vs: Parameters<typeof grupoAtual>[0]) => acoesDaVersao(grupoAtual(vs)!);

describe("grupoAtual", () => {
  it("sem versões → null", () => expect(grupoAtual([])).toBeNull());

  it("viva = maior versão do grupo mais recente; conta correções, tentativas e custo", () => {
    const g = grupoAtual([
      versao({ versao: 3, motivoVersao: "nova_tentativa", estado: "aguarda_aprovacao" }),
      versao({ versao: 2, motivoVersao: "correcao", estado: "falhou" }),
      versao({ versao: 1, estado: "corrigir" }),
      versao({ grupoId: "66666666-6666-4666-8666-666666666666", estado: "aprovado" })
    ])!;
    expect(g.viva.versao).toBe(3);
    expect(g).toMatchObject({ nCorrecoes: 1, nTentativas: 1 });
    expect(g.anteriores.map((v) => v.versao)).toEqual([2, 1]);
    expect(g.custoGrupoUsd).toBeCloseTo(0.27, 10);
  });
});

describe("1B4.2 — T5: botões por estado", () => {
  it("aguarda_aprovacao: aprovar, corrigir e rejeitar", () => {
    expect(acoes([versao()])).toMatchObject({ aprovar: true, corrigir: true, rejeitar: true, gerarCorrecao: false, novaTentativa: false, interromper: false, aviso: null });
  });

  it.each(["rascunho", "em_revisao", "corrigir", "falhou", "aprovado", "rejeitado"] as const)("%s: sem aprovar", (estado) => {
    expect(acoes([versao({ estado })]).aprovar).toBe(false);
  });

  it("corrigir (Revisor reprovou): gerar correção e rejeitar", () => {
    expect(acoes([versao({ estado: "corrigir", parecer: PARECER_REPROVADO })])).toMatchObject({ gerarCorrecao: true, rejeitar: true, corrigir: false });
  });

  it("em curso: só interromper", () => {
    for (const estado of ["rascunho", "em_revisao"] as const) {
      expect(acoes([versao({ estado, conteudo: null, parecer: null })])).toEqual({
        aprovar: false, corrigir: false, rejeitar: false, gerarCorrecao: false, novaTentativa: false, interromper: true, aviso: null
      });
    }
  });

  it.each(["aprovado", "rejeitado"] as const)("%s (final): nenhum botão", (estado) => {
    expect(acoes([versao({ estado })])).toEqual({
      aprovar: false, corrigir: false, rejeitar: false, gerarCorrecao: false, novaTentativa: false, interromper: false, aviso: null
    });
  });

  it("falhou: nova tentativa até 2; depois aviso", () => {
    expect(acoes([versao({ estado: "falhou" })])).toMatchObject({ novaTentativa: true, aviso: null });
    const esgotado = [
      versao({ versao: 3, motivoVersao: "nova_tentativa", estado: "falhou" }),
      versao({ versao: 2, motivoVersao: "nova_tentativa", estado: "falhou" }),
      versao({ versao: 1, estado: "falhou" })
    ];
    expect(acoes(esgotado)).toMatchObject({ novaTentativa: false, aviso: MENSAGEM_LIMITE_TENTATIVAS });
  });
});

describe("1B4.3 — limite de correções", () => {
  it("a mensagem é a do plano", () => {
    expect(MENSAGEM_LIMITE_CORRECOES).toBe("Já usou as 3 correções. Aprove ou rejeite esta versão.");
  });

  it("com 2 correções ainda pode corrigir; com 3 não, e vê a mensagem", () => {
    expect(acoes(grupoComCorrecoes(2, "aguarda_aprovacao"))).toMatchObject({ corrigir: true, aviso: null });
    expect(acoes(grupoComCorrecoes(3, "aguarda_aprovacao"))).toMatchObject({ corrigir: false, aprovar: true, rejeitar: true, aviso: MENSAGEM_LIMITE_CORRECOES });
    expect(acoes(grupoComCorrecoes(3, "corrigir"))).toMatchObject({ gerarCorrecao: false, rejeitar: true, aviso: MENSAGEM_LIMITE_CORRECOES });
  });
});

describe("1B4.1 — T13: botão principal", () => {
  it("sem versões: 'Gerar textos (≈ $0,09)', ativo", () => {
    expect(botaoGerar({ previsao: PREVISAO, ia: IA, grupo: null })).toEqual({ visivel: true, ativo: true, rotulo: "Gerar textos (≈ $0,09)", motivo: null });
  });

  it("versão final: 'Gerar textos novos'; versão por decidir: botão escondido", () => {
    expect(botaoGerar({ previsao: PREVISAO, ia: IA, grupo: grupoAtual([versao({ estado: "aprovado" })]) })).toMatchObject({ visivel: true, rotulo: "Gerar textos novos (≈ $0,09)" });
    expect(botaoGerar({ previsao: PREVISAO, ia: IA, grupo: grupoAtual([versao()]) }).visivel).toBe(false);
  });

  it("desativado com o motivo: prejuízo, reserva acima do limite, IA indisponível", () => {
    expect(botaoGerar({ previsao: { ...PREVISAO, bloqueio: "Prejuízo" }, ia: IA, grupo: null })).toMatchObject({ ativo: false, motivo: "Prejuízo" });
    expect(botaoGerar({ previsao: { ...PREVISAO, cabe: false, motivo: "Acima de $0,50" }, ia: IA, grupo: null })).toMatchObject({ ativo: false, motivo: "Acima de $0,50" });
    expect(botaoGerar({ previsao: PREVISAO, ia: { disponivel: false, motivo: "Sem chave.", acao: "Configure." }, grupo: null })).toMatchObject({ ativo: false, motivo: "Sem chave. Configure." });
    expect(botaoGerar({ previsao: null, ia: IA, grupo: null }).ativo).toBe(false);
  });
});

describe("1B4.5 — erros com ação", () => {
  it("usa a mensagem e a ação do servidor", () => {
    expect(erroDaResposta(429, { ok: false, erro: { codigo: "limite_do_vendaflow", mensagem: "Limite diário atingido.", acao: "Volte amanhã." } }))
      .toEqual({ codigo: "limite_do_vendaflow", mensagem: "Limite diário atingido.", acao: "Volte amanhã." });
  });

  it.each([
    [401, null, "Entre de novo."],
    [502, "<html>", "Tente de novo daqui a pouco."],
    [400, {}, "Recarregue a página e tente de novo."]
  ])("sem corpo útil (%i) → mensagem com ação", (status, corpo, acao) => {
    const e = erroDaResposta(status, corpo);
    expect(e.mensagem.length).toBeGreaterThan(0);
    expect(e.acao).toBe(acao);
  });
});

describe("textos auxiliares", () => {
  it("objeções numa só cópia", () => {
    expect(textoObjecoes(CONTEUDO)).toBe("É caro?\nSai a 12 500 Kz por escova.\n\nDemora?\nEntregamos em 48 horas.\n\nFunciona?\nTem garantia de 7 dias.");
  });

  it("motivos do parecer em português", () => {
    expect(motivosDoParecer(PARECER_REPROVADO)).toEqual(['"cura" (anuncioCurto): Promessa de saúde proibida na Meta']);
    expect(motivosDoParecer(null)).toEqual([]);
  });
});
