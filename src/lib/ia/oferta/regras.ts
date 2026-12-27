// Verificação grátis da proposta (plano MVP-1C, 1C1.3 e D-1C-5). Só assinala: quem decide é o
// utilizador. Apanha termos de risco, palavras proibidas, valores em dinheiro, números que não
// estão nos dados do produto e compromissos (garantia, desconto, entrega…) sem apoio neles.
// Não apanha uma afirmação falsa sem números nem compromissos: essa só se vê ao ler.

import {
  extrairValoresMonetarios,
  lerNumero,
  normalizar,
  NUMERO,
  palavrasProibidasNosCampos,
  termosRiscoNosCampos,
  type CampoTexto
} from "@/lib/ia/copy/revisor-regras";
import type { ContextoMercado } from "@/lib/ia/copy/contexto";
import { camposDaProposta, camposDasSugestoes, type RespostaProposta } from "@/lib/ia/oferta/esquema";
import type { AnguloOferta, Produto } from "@/types";

export type ProdutoProposta = Pick<
  Produto,
  "nome" | "tipo" | "nicho" | "promessaPrincipal" | "publicoAlvo" | "provas" | "restricoes"
>;

export type TipoAvisoProposta = "termo_risco" | "palavra_proibida" | "valor_monetario" | "numero_sem_origem" | "compromisso_sem_origem";

export type AvisoProposta = {
  /** Ângulo da proposta, ou "sugestoes". */
  origem: AnguloOferta | "sugestoes";
  campo: string;
  tipo: TipoAvisoProposta;
  encontrado: string;
  motivo: string;
};

const UNIDADES: Readonly<Record<string, number>> = {
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12,
  treze: 13, catorze: 14, quinze: 15, dezasseis: 16, dezassete: 17, dezoito: 18, dezanove: 19, cem: 100, mil: 1000
};
const DEZENAS: Readonly<Record<string, number>> = {
  vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90
};
// "um" e "uma" ficam de fora: quase sempre são artigos.
const POR_EXTENSO = new RegExp(
  String.raw`(?<!\p{L})(?:(${Object.keys(DEZENAS).join("|")})(?:\s+e\s+(um|uma|${Object.keys(UNIDADES).slice(0, 9).join("|")}))?|(${Object.keys(UNIDADES).join("|")}))(?!\p{L})`,
  "gu"
);

/** Números de um texto, em algarismos ou por extenso. */
export function extrairNumeros(texto: string): Array<{ trecho: string; valor: number }> {
  const algarismos = [...texto.matchAll(new RegExp(NUMERO, "gu"))].map((m) => ({ trecho: m[0], valor: lerNumero(m[0]) }));
  const extenso = [...normalizar(texto).matchAll(POR_EXTENSO)].map((m) => ({
    trecho: m[0],
    valor: m[1] ? DEZENAS[m[1]] + (m[2] ? (UNIDADES[m[2]] ?? 1) : 0) : UNIDADES[m[3]]
  }));
  return [...algarismos, ...extenso];
}

// Sobre texto normalizado (minúsculas, sem acentos).
const COMPROMISSOS: ReadonlyArray<{ padrao: RegExp; nome: string }> = [
  { padrao: /\bgaranti\p{L}*/u, nome: "garantia" },
  { padrao: /\b(devol[uv]\p{L}*|reembols\p{L}*|dinheiro de volta)/u, nome: "devolução do dinheiro" },
  { padrao: /\b(trocas?|trocamos|substitu\p{L}*)\b/u, nome: "troca" },
  { padrao: /\b(gratis|gratuit\p{L}*|brindes?|bonus)\b/u, nome: "oferta grátis ou bónus" },
  { padrao: /\b(descontos?|promoc\p{L}*|metade do preco)\b/u, nome: "desconto" },
  { padrao: /\b(entreg\p{L}*\s+(?:\p{L}+\s+){0,2}(?:rapid\p{L}*|imediat\p{L}*|hoje|amanha|mesmo dia))/u, nome: "prazo de entrega" },
  { padrao: /\b(pag\p{L}*\s+(?:\p{L}+\s+){0,3}(?:entrega|receber|recebe))\b/u, nome: "pagamento na entrega" },
  { padrao: /\b(ultim[ao]s\s+(?:unidades|pecas|vagas)|stock limitado|so hoje)\b/u, nome: "escassez" }
];

export function textoDoProduto(p: ProdutoProposta): string {
  return [p.nome, p.nicho, p.promessaPrincipal, p.publicoAlvo, p.provas ?? "", p.restricoes ?? ""].join("\n");
}

export type EntradaRegrasProposta = {
  resposta: RespostaProposta;
  produto: ProdutoProposta;
  palavrasProibidas: readonly string[];
  contexto: ContextoMercado;
};

function avisosComuns(campos: readonly CampoTexto[], e: EntradaRegrasProposta): Omit<AvisoProposta, "origem">[] {
  return [
    ...termosRiscoNosCampos(campos, e.produto.tipo).map((f) => ({ ...f, tipo: "termo_risco" as const })),
    ...palavrasProibidasNosCampos(campos, e.palavrasProibidas).map((f) => ({
      campo: f.campo,
      tipo: "palavra_proibida" as const,
      encontrado: f.palavra,
      motivo: "Palavra proibida da marca."
    })),
    ...campos.flatMap(({ campo, texto }) =>
      extrairValoresMonetarios(texto, e.contexto).map(({ trecho }) => ({
        campo,
        tipo: "valor_monetario" as const,
        encontrado: trecho,
        motivo: "A IA não define preços. Confirme ou retire este valor."
      }))
    )
  ];
}

export function verificarProposta(e: EntradaRegrasProposta): AvisoProposta[] {
  const base = textoDoProduto(e.produto);
  const baseNormalizada = normalizar(base);
  const conhecidos = new Set(extrairNumeros(base).map((n) => n.valor));

  const dasPropostas = e.resposta.propostas.flatMap((p) => {
    const campos = camposDaProposta(p);
    const semOrigem = campos.flatMap(({ campo, texto }): Omit<AvisoProposta, "origem">[] => {
      // Os valores em dinheiro já têm o seu aviso: não se repetem como números.
      const semDinheiro = extrairValoresMonetarios(texto, e.contexto).reduce((t, v) => t.replace(v.trecho, " "), texto);
      const normalizado = normalizar(texto);
      return [
        ...extrairNumeros(semDinheiro)
          .filter((n) => !conhecidos.has(n.valor))
          .map((n) => ({
            campo,
            tipo: "numero_sem_origem" as const,
            encontrado: n.trecho,
            motivo: "Este número não está nos dados do produto. Confirme-o ou retire-o."
          })),
        ...COMPROMISSOS.flatMap(({ padrao, nome }) => {
          const m = padrao.exec(normalizado);
          if (!m || padrao.test(baseNormalizada)) return [];
          return [{
            campo,
            tipo: "compromisso_sem_origem" as const,
            encontrado: m[0],
            motivo: `Compromisso que não está nos dados do produto (${nome}). Só o mantenha se o puder cumprir.`
          }];
        })
      ];
    });
    return [...avisosComuns(campos, e), ...semOrigem].map((a) => ({ origem: p.angulo, ...a }));
  });

  // Nas sugestões, bónus, garantias e prazos são ideias por confirmar: não se assinalam.
  const dasSugestoes = avisosComuns(camposDasSugestoes(e.resposta.sugestoes), e).map((a) => ({
    origem: "sugestoes" as const,
    ...a
  }));
  return [...dasPropostas, ...dasSugestoes];
}
