// Verificação grátis da proposta (plano MVP-1C, 1C1.3 e D-1C-5). Só assinala: quem decide é o
// utilizador. Apanha termos de risco, palavras proibidas, valores em dinheiro, números que não
// estão nos dados do produto e compromissos, provas ou lideranças sem apoio neles. O que conta
// como apoio está em `evidencia.ts`: uma proibição nunca conta.
// São listas de expressões: não garantem que uma frase é verdadeira. Quem confirma é o utilizador.

import {
  extrairValoresMonetarios,
  normalizar,
  palavrasProibidasNosCampos,
  termosRiscoNosCampos,
  type CampoTexto
} from "@/lib/ia/copy/revisor-regras";
import type { ContextoMercado } from "@/lib/ia/copy/contexto";
import { camposDaProposta, camposDasSugestoes, type RespostaProposta } from "@/lib/ia/oferta/esquema";
import { analisarNumeros, evidenciaDoProduto } from "@/lib/ia/oferta/evidencia";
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

/** Números de um texto, em algarismos ou por extenso (primeiro os que estão em algarismos). */
export function extrairNumeros(texto: string): Array<{ trecho: string; valor: number }> {
  const numeros = analisarNumeros(texto);
  return [...numeros.filter((n) => n.emAlgarismos), ...numeros.filter((n) => !n.emAlgarismos)].map(({ trecho, valor }) => ({ trecho, valor }));
}

// Sobre texto normalizado (minúsculas, sem acentos).
const COMPROMISSOS: ReadonlyArray<{ padrao: RegExp; nome: string }> = [
  { padrao: /\bgaranti\p{L}*/u, nome: "garantia" },
  { padrao: /\bgarantia\s+(?:total|vitalicia|absoluta|completa|incondicional)\b/u, nome: "garantia total" },
  { padrao: /\b(devol[uv]\p{L}*|reembols\p{L}*|dinheiro de volta)/u, nome: "devolução do dinheiro" },
  { padrao: /\b(trocas?|trocamos|substitu\p{L}*)\b/u, nome: "troca" },
  { padrao: /\b(gratis|gratuit\p{L}*|brindes?|bonus)\b/u, nome: "oferta grátis ou bónus" },
  { padrao: /\b(descontos?|promoc\p{L}*|metade do preco)\b/u, nome: "desconto" },
  {
    padrao: /\b(?:entreg|cheg(?!\p{L}*\s+de\b)|receb)\p{L}*\s+(?:\p{L}+\s+){0,3}(?:rapid\p{L}*|imediat\p{L}*|hoje|amanha|mesmo dia|proprio dia)/u,
    nome: "prazo de entrega"
  },
  { padrao: /\b(pag\p{L}*\s+(?:\p{L}+\s+){0,3}(?:entrega|receber|recebe))\b/u, nome: "pagamento na entrega" },
  { padrao: /\b(?:ou nao pag\p{L}*|so pag\p{L}* se|fi(?:ca|que) com o dinheiro|compra sem risco|risco zero)\b/u, nome: "satisfação ou não paga" },
  {
    padrao: /\b(?:ultim[ao]s\s+(?:unidades|pecas|vagas)|(?:stock|estoque)\s+(?:\p{L}+\s+)?(?:limitad\p{L}*|esgot\p{L}*|a acabar)|quase esgotad\p{L}*|poucas unidades|restam|so hoje)\b/u,
    nome: "escassez"
  }
];

// Provas e autoridade: `radical` é o grupo com o tipo de afirmação e `alvo` o de quem a sustenta.
const AFIRMACOES: ReadonlyArray<{ padrao: RegExp; radical: number; alvo?: number }> = [
  { padrao: /\b(test|comprov|certific|homolog|aprov|valid)ad[oa]s?\b(?:\s+(?:em|n[oa]s?|por|pel[oa]s?)\s+(\p{L}+))?/gu, radical: 1, alvo: 2 },
  { padrao: /\b(recomend)ad[oa]s?\b(?!\s+para\b)(?:\s+(?:por|pel[oa]s?)\s+(\p{L}+))?/gu, radical: 1, alvo: 2 },
  { padrao: /\b(\p{L}+)\s+(recomend)am?\b/gu, radical: 2, alvo: 1 },
  { padrao: /\b(mais (?:vendid|procurad|popular|usad|escolhid))\p{L}*(?:\s+(?:de|d[oa]s?|em|n[oa]s?)\s+(\p{L}+))?/gu, radical: 1, alvo: 2 },
  { padrao: /\b(lider|campea)\p{L}*\s+(?:de|d[oa])\s+(vendas|mercado)\b/gu, radical: 1, alvo: 2 },
  { padrao: /\b(estudo|pesquisa|cientista|especialista|medico)s?\s+(?:prova|mostra|comprova|indica|confirma|aprova|garante|dize)m?\b/gu, radical: 1 },
];

/** Início da palavra, igual nas duas grafias ("electricistas" / "eletricistas"). */
function raiz(palavra: string): string {
  return palavra.replace(/[cp](?=[tc])/g, "").slice(0, 6);
}

/** Afirmações de prova ou autoridade sem evidência explícita no campo das provas. */
function afirmacoesSemProva(texto: string, provas: readonly string[]): string[] {
  const oracoes = normalizar(texto).split(/(?<=\?)|[.;!\n]/).filter((o) => !o.trim().endsWith("?"));
  return oracoes.flatMap((oracao) =>
    AFIRMACOES.flatMap(({ padrao, radical: r, alvo: a }) =>
      [...oracao.matchAll(padrao)]
        .filter((m) => {
          const radical = m[r];
          const alvo = a ? m[a] : undefined;
          return !provas.some(
            (p) => new RegExp(`\\b${radical}`).test(p) && (!alvo || p.split(/[^\p{L}]+/u).some((q) => raiz(q) === raiz(alvo)))
          );
        })
        .map((m) => m[0].trim())
    )
  );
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
  const evidencia = evidenciaDoProduto(e.produto);

  const dasPropostas = e.resposta.propostas.flatMap((p) => {
    const campos = camposDaProposta(p);
    const semOrigem = campos.flatMap(({ campo, texto }): Omit<AvisoProposta, "origem">[] => {
      // Os valores em dinheiro já têm o seu aviso: não se repetem como números.
      const semDinheiro = extrairValoresMonetarios(texto, e.contexto).reduce((t, v) => t.replace(v.trecho, " "), texto);
      const normalizado = normalizar(texto);
      return [
        ...analisarNumeros(semDinheiro)
          .filter((n) => !evidencia.apoiaNumero(n))
          .map((n) => ({
            campo,
            tipo: "numero_sem_origem" as const,
            encontrado: n.trecho,
            motivo: "Este número, com esta unidade e este sentido, não está nos dados do produto. Confirme-o ou retire-o."
          })),
        ...COMPROMISSOS.flatMap(({ padrao, nome }) => {
          const m = padrao.exec(normalizado);
          if (!m || evidencia.factos.some((f) => padrao.test(f))) return [];
          return [{
            campo,
            tipo: "compromisso_sem_origem" as const,
            encontrado: m[0],
            motivo: `Compromisso que não está nos dados do produto (${nome}). Só o mantenha se o puder cumprir.`
          }];
        }),
        ...afirmacoesSemProva(texto, evidencia.provas).map((encontrado) => ({
          campo,
          tipo: "compromisso_sem_origem" as const,
          encontrado,
          motivo: "Afirmação não comprovada: não há evidência explícita nas provas do produto. Junte a prova ou retire-a."
        }))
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
