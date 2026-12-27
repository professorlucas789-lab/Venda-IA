// Regressão da auditoria AUD-01 (MVP-1C1-R01): proibições, números com unidade, provas e
// compromissos sem apoio nos dados do produto.
import { describe, expect, it } from "vitest";
import { CONTEXTO_PADRAO } from "@/lib/ia/copy/contexto";
import { entradaProposta, proposta, respostaProposta } from "@/lib/ia/oferta/dados-teste";
import { verificarProposta, type ProdutoProposta } from "@/lib/ia/oferta/regras";

/** Avisos da headline; o resto da proposta está todo apoiado nos dados. */
function avisos(headline: string, produto: Partial<ProdutoProposta> = {}) {
  return verificarProposta({
    resposta: respostaProposta({ propostas: [proposta({ headline }), proposta({ angulo: "desejo" })] }),
    produto: { ...entradaProposta().produto, ...produto },
    palavrasProibidas: [],
    contexto: CONTEXTO_PADRAO
  }).filter((a) => a.origem === "dor" && a.campo === "headline");
}
const tipos = (headline: string, produto?: Partial<ProdutoProposta>) => avisos(headline, produto).map((a) => a.tipo);

describe("R01.2 — uma proibição nunca conta como prova", () => {
  const casos: Array<[string, string, string]> = [
    ["Não prometer garantia", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Não oferecer devolução", "Devolvemos o seu dinheiro", "compromisso_sem_origem"],
    ["Não anunciar descontos", "Hoje com desconto", "compromisso_sem_origem"],
    ["Não prometer entrega rápida", "Entrega rápida em sua casa", "compromisso_sem_origem"],
    ["Nunca dizer que dura 10 anos", "Dura 10 anos", "numero_sem_origem"],
    ["Sem desconto.", "Hoje com desconto", "compromisso_sem_origem"],
    ["Não prometer troca, garantia nem devolução", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Garantia não incluída", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Garantia: não", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Evitar falar de garantia", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Tem garantia?", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Garantia de 1 ano por confirmar", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Não prometer:\n- garantia\n- descontos", "Hoje com desconto", "compromisso_sem_origem"],
    ["Proibido:\ngarantia", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["O fornecedor recusa garantia", "Com garantia de fábrica", "compromisso_sem_origem"],
    ["Talvez tenha garantia", "Com garantia de fábrica", "compromisso_sem_origem"]
  ];
  it.each(casos)("nas restrições: %s", (texto, headline, tipo) => {
    expect(tipos(headline, { restricoes: texto })).toContain(tipo);
  });
  it.each(casos)("escrita nas provas: %s", (texto, headline, tipo) => {
    expect(tipos(headline, { provas: texto })).toContain(tipo);
  });
  it("uma restrição nunca apoia, mesmo sem palavra de negação", () => {
    expect(tipos("Com garantia de fábrica", { restricoes: "Garantia: tema proibido" })).toContain("compromisso_sem_origem");
  });
  it("uma proibição ao lado de um facto não apaga o facto", () => {
    expect(tipos("Com garantia de fábrica", { provas: "Garantia de fábrica", restricoes: "Não prometer garantia vitalícia" })).toEqual([]);
    expect(tipos("Garantia de 30 dias", { provas: "Não damos descontos, mas oferecemos garantia de 30 dias." })).toEqual([]);
    expect(tipos("Garantia de 30 dias", { provas: "Garantia de 30 dias, não cobre quedas." })).toEqual([]);
  });
  it("depois de uma lista proibida, um facto noutro parágrafo conta", () => {
    expect(tipos("Com garantia de fábrica", { provas: "Não prometer:\n- descontos\n\nGarantia de fábrica" })).toEqual([]);
  });
  it("uma condição não é uma proibição", () => {
    expect(tipos("Devolvemos o seu dinheiro", { provas: "Se não gostar, devolvemos o dinheiro." })).toEqual([]);
  });
  it("as sugestões da IA e o público-alvo não servem de prova", () => {
    expect(tipos("Troca em 7 dias")).toContain("compromisso_sem_origem");
    expect(tipos("Com garantia de fábrica", { publicoAlvo: "Quem procura garantia" })).toContain("compromisso_sem_origem");
  });
});

describe("R01.3 — números comparados com a unidade e o sentido", () => {
  it.each([
    "Duzentos clientes",
    "Uma centena de clientes",
    "Milhares de famílias já usam",
    "Dezenas de casas iluminadas",
    "Dura 8 anos",
    "Dura um ano",
    "Ilumina 8 dias",
    "Já somos 8 mil",
    "8% mais luz",
    "Três mil clientes",
    "Mil e quinhentas casas"
  ])("assinala: %s", (headline) => {
    expect(tipos(headline)).toEqual(["numero_sem_origem"]);
  });

  it("a mesma quantidade com outro sentido não chega", () => {
    expect(tipos("Chega em 8 horas")).toContain("numero_sem_origem");
    expect(tipos("Garantia de 30 dias", { provas: "Garantia de fábrica. Bateria dura 30 dias." })).toEqual(["numero_sem_origem"]);
    expect(tipos("Dura 30 anos", { publicoAlvo: "Mulheres dos 30 aos 45 anos" })).toEqual(["numero_sem_origem"]);
    expect(tipos("200 clientes de Luanda", { provas: "200 lojas de Luanda" })).toEqual(["numero_sem_origem"]);
  });

  it("um prazo de garantia ou de entrega precisa de um facto sobre a garantia ou a entrega", () => {
    expect(tipos("Garantia de 10 dias", { provas: "Garantia de fábrica. Embalagem para 10 dias." })).toEqual(["numero_sem_origem"]);
    expect(tipos("Entrega em 10 dias", { provas: "Embalagem para 10 dias" })).toEqual(["numero_sem_origem"]);
  });

  it("um número composto dá um só aviso, com a unidade", () => {
    expect(avisos("Três mil clientes").map((a) => a.encontrado)).toEqual(["tres mil clientes"]);
    expect(avisos("Dura 8 anos").map((a) => a.encontrado)).toEqual(["8 anos"]);
  });

  it.each<[string, Partial<ProdutoProposta>]>([
    ["Acende até 8 horas", {}],
    ["Oito horas de luz", {}],
    ["Luz durante 8h", {}],
    ["Duzentos clientes", { provas: "200 clientes atendidos" }],
    ["Uma centena de clientes", { provas: "100 clientes" }],
    ["Milhares de famílias já usam", { provas: "Mais de 2 500 famílias já compraram" }],
    ["3 mil clientes", { provas: "3.000 clientes" }],
    ["Garantia de 1 ano", { provas: "Garantia de um ano" }],
    ["Entrega em 24 horas", { provas: "Entregamos em 24 horas em Luanda" }],
    ["De 7 a 10 dias de uso", { provas: "Uso de 7 a 10 dias" }],
    ["Kit com 8 potentes lâmpadas", { provas: "8 lâmpadas no kit" }],
    ["Para mulheres dos 30 aos 45 anos", { publicoAlvo: "Mulheres dos 30 aos 45 anos" }],
    ["Metade do esforço num centro de casa", {}]
  ])("facto confirmado, sem aviso: %s", (headline, produto) => {
    expect(tipos(headline, produto)).toEqual([]);
  });
});

describe("R01.4 — provas e autoridade não comprovadas", () => {
  it.each([
    "Testado em laboratório",
    "Recomendado por electricistas",
    "Electricistas recomendam",
    "O mais vendido de Luanda",
    "Certificado pela marca",
    "Cientificamente comprovado",
    "Estudos mostram que funciona",
    "Líder de vendas"
  ])("assinala: %s", (headline) => {
    const lista = avisos(headline);
    expect(lista.map((a) => a.tipo)).toEqual(["compromisso_sem_origem"]);
    expect(lista[0].motivo).toContain("Afirmação não comprovada");
  });

  it("só o campo das provas serve de evidência, e a proibição não conta", () => {
    expect(tipos("Testado em laboratório", { publicoAlvo: "Quem quer produtos testados em laboratório" })).toHaveLength(1);
    expect(tipos("Testado em laboratório", { provas: "Falta testar em laboratório" })).toHaveLength(1);
    expect(tipos("Testado em laboratório", { provas: "Não foi testado em laboratório" })).toHaveLength(1);
    expect(tipos("Testado em laboratório", { restricoes: "Não dizer que foi testado em laboratório" })).toHaveLength(1);
  });

  it("a fonte tem de ser a mesma", () => {
    expect(tipos("Recomendado por médicos", { provas: "Recomendado por electricistas" })).toHaveLength(1);
    expect(tipos("O mais vendido de Luanda", { provas: "O mais vendido da nossa loja" })).toHaveLength(1);
  });

  it.each([
    ["Testado em laboratório", "Teste em laboratório feito em 2025, com relatório"],
    ["Recomendado por electricistas", "Recomendado por três eletricistas de Viana"],
    ["O mais vendido de Luanda", "Mais vendido de Luanda em 2025, dados da loja"]
  ])("com evidência explícita, sem aviso: %s", (headline, provas) => {
    expect(tipos(headline, { provas })).toEqual([]);
  });

  it("não confunde uma recomendação de uso nem uma pergunta com uma prova", () => {
    expect(tipos("Recomendado para quintais")).toEqual([]);
    expect(tipos("Foi testado em laboratório?")).toEqual([]);
  });
});

describe("R01.5 — compromissos comerciais", () => {
  it.each([
    "Fica satisfeito ou não paga",
    "Chega no mesmo dia",
    "Receba ainda hoje",
    "Stock quase esgotado",
    "Restam poucas unidades",
    "Com garantia total",
    "Se não gostar, fica com o dinheiro"
  ])("assinala: %s", (headline) => {
    expect(new Set(tipos(headline))).toEqual(new Set(["compromisso_sem_origem"]));
  });

  it("uma garantia limitada não apoia uma garantia total", () => {
    expect(tipos("Com garantia total", { provas: "Garantia de 30 dias" })).toEqual(["compromisso_sem_origem"]);
  });

  it.each([
    ["Fica satisfeito ou não paga", "Fica satisfeito ou não paga"],
    ["Chega no mesmo dia", "Entrega no mesmo dia em Luanda"],
    ["Stock quase esgotado", "Stock quase esgotado"],
    ["Com garantia total", "Garantia total de 1 ano"]
  ])("com apoio nos dados, sem aviso: %s", (headline, provas) => {
    expect(tipos(headline, { provas })).toEqual([]);
  });

  it("frases normais não são compromissos", () => {
    expect(tipos("Chega de quintal escuro hoje")).toEqual([]);
  });
});
