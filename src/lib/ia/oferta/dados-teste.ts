// Dados de exemplo dos testes da proposta de oferta (sem rede).
import { CONTEXTO_PADRAO } from "@/lib/ia/copy/contexto";
import type { PropostaOferta, RespostaProposta } from "@/lib/ia/oferta/esquema";
import type { EntradaProposta } from "@/lib/ia/oferta/instrucoes";

export function entradaProposta(extra: Partial<EntradaProposta> = {}): EntradaProposta {
  return {
    produto: {
      nome: "Luz solar com sensor",
      tipo: "fisico",
      nicho: "casa",
      promessaPrincipal: "Quintal iluminado sem gastar energia da rede. Acende até 8 horas.",
      publicoAlvo: "Famílias em Luanda com quintal.",
      provas: "Resiste à chuva.",
      restricoes: ""
    },
    marca: { nome: "Clara", tomDeVoz: "Próximo", publico: null, palavrasProibidas: ["barato"] },
    preferencias: ["Usar frases curtas."],
    contexto: CONTEXTO_PADRAO,
    ...extra
  };
}

export function proposta(extra: Partial<PropostaOferta> = {}): PropostaOferta {
  return {
    angulo: "dor",
    nome: "Quintal às escuras",
    headline: "Chega de entrar em casa às escuras",
    promessa: "O seu quintal iluminado sem gastar energia da rede",
    objecoes: [
      { objecao: "Funciona com chuva?", resposta: "Sim, resiste à chuva." },
      { objecao: "Gasta energia?", resposta: "Não gasta energia da rede." },
      { objecao: "Dura a noite?", resposta: "Acende até 8 horas." }
    ],
    ...extra
  };
}

export function respostaProposta(extra: Partial<RespostaProposta> = {}): RespostaProposta {
  return {
    versaoEsquema: 1,
    propostas: [proposta(), proposta({ angulo: "desejo", nome: "Quintal acolhedor", headline: "Um quintal bonito à noite" })],
    sugestoes: {
      bonus: ["Suporte de parede"],
      garantias: ["Troca em 7 dias se não funcionar"],
      provasEmFalta: ["Fotografia da luz acesa num quintal"],
      publico: "",
      restricoes: ""
    },
    ...extra
  };
}
