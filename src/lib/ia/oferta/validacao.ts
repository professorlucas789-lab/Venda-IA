// Validação da resposta da IA com a proposta de oferta (plano MVP-1C, 1C1.1).
// A forma vem garantida pelo esquema JSON; aqui verificam-se quantidades, tamanhos e vazios.

import { eObjeto, lerJson, verificarFim, type Interpretacao, type RespostaIA } from "@/lib/ia/copy/validacao";
import { LIMITES_PROPOSTA, type PropostaOferta, type RespostaProposta } from "@/lib/ia/oferta/esquema";
import { ANGULOS_OFERTA, type AnguloOferta, type Objecao } from "@/types";

const L = LIMITES_PROPOSTA;

class Invalida extends Error {}

/** Comprimento como no formulário (`String.length`), para nunca propor o que ele recusa. */
function texto(v: unknown, max: number, nome: string, vazioAceite = false): string {
  if (typeof v !== "string") throw new Invalida(`${nome} em falta`);
  const limpo = v.trim();
  if (!limpo && !vazioAceite) throw new Invalida(`${nome} em falta`);
  if (limpo.length > max) throw new Invalida(`${nome} com mais de ${max} caracteres`);
  return limpo;
}

function lista(v: unknown, max: number, nome: string): string[] {
  if (!Array.isArray(v)) throw new Invalida(`${nome} em falta`);
  if (v.length > max) throw new Invalida(`${nome}: máximo de ${max} (vieram ${v.length})`);
  return v.map((item) => texto(item, L.sugestoes.item, nome));
}

function lerProposta(v: unknown): PropostaOferta {
  if (!eObjeto(v)) throw new Invalida("proposta em falta");
  if (!ANGULOS_OFERTA.includes(v.angulo as AnguloOferta)) throw new Invalida("ângulo desconhecido");
  const angulo = v.angulo as AnguloOferta;
  const o = L.objecoes;
  if (!Array.isArray(v.objecoes) || v.objecoes.length < o.min || v.objecoes.length > o.max) {
    throw new Invalida(`são precisas ${o.min} a ${o.max} objeções em cada proposta`);
  }
  const objecoes: Objecao[] = v.objecoes.map((x) => {
    if (!eObjeto(x)) throw new Invalida("objeção em falta");
    return { objecao: texto(x.objecao, o.objecao, "objeção"), resposta: texto(x.resposta, o.resposta, "resposta à objeção") };
  });
  return {
    angulo,
    nome: texto(v.nome, L.nome, "nome da oferta"),
    headline: texto(v.headline, L.headline, "headline"),
    promessa: texto(v.promessa, L.promessa, "promessa"),
    objecoes
  };
}

/** Transforma a resposta da IA numa proposta válida, ou devolve o motivo em português. */
export function interpretarRespostaProposta(r: RespostaIA): Interpretacao<RespostaProposta> {
  const fim = verificarFim(r);
  if (fim) return { ok: false, motivo: fim };
  const json = lerJson(r.texto);
  if (!json.ok) return json;
  try {
    const v = json.valor;
    if (!eObjeto(v) || !Array.isArray(v.propostas)) throw new Invalida("propostas em falta");
    const lidas = v.propostas.map(lerProposta);
    const propostas = ANGULOS_OFERTA.flatMap((a) => lidas.filter((p) => p.angulo === a));
    if (propostas.length !== ANGULOS_OFERTA.length || new Set(propostas.map((p) => p.angulo)).size !== ANGULOS_OFERTA.length) {
      throw new Invalida("é precisa uma proposta de cada ângulo (dor e desejo)");
    }
    const s = v.sugestoes;
    if (!eObjeto(s)) throw new Invalida("sugestões em falta");
    return {
      ok: true,
      valor: {
        versaoEsquema: 1,
        propostas,
        sugestoes: {
          bonus: lista(s.bonus, L.sugestoes.bonus, "bónus sugeridos"),
          garantias: lista(s.garantias, L.sugestoes.garantias, "garantias sugeridas"),
          provasEmFalta: lista(s.provasEmFalta, L.sugestoes.provasEmFalta, "provas em falta"),
          publico: texto(s.publico, L.sugestoes.texto, "público sugerido", true),
          restricoes: texto(s.restricoes, L.sugestoes.texto, "restrições sugeridas", true)
        }
      }
    };
  } catch (erro) {
    if (erro instanceof Invalida) return { ok: false, motivo: `Proposta inválida: ${erro.message}.` };
    throw erro;
  }
}
