// Dados de exemplo partilhados pelos testes do Copywriter (sem rede).
import { CONTEXTO_PADRAO } from "@/lib/ia/copy/contexto";
import type { EntradaCopywriter } from "@/lib/ia/copy/instrucoes";

export function entradaCopywriter(extra: Partial<EntradaCopywriter> = {}): EntradaCopywriter {
  return {
    produto: {
      nome: "Escova alisadora",
      tipo: "fisico",
      nicho: "beleza",
      promessaPrincipal: "Cabelo liso em 10 minutos, sem salão.",
      publicoAlvo: "Mulheres de 20 a 45 anos em Luanda.",
      provas: "Garantia de 7 dias.",
      restricoes: ""
    },
    oferta: {
      nome: "Kit 2 · dor",
      angulo: "dor",
      headline: "Chega de horas no salão",
      promessa: "Cabelo liso em casa",
      bonus: "Pente grátis",
      garantia: undefined,
      precoOferta: 25000,
      quantidade: 2,
      pagamentoNaEntrega: true,
      objecoes: [{ objecao: "É caro", resposta: "Sai mais barato que o salão." }]
    },
    marca: { nome: "Lisa", tomDeVoz: "Próximo e alegre", publico: null, palavrasProibidas: ["barato"] },
    preferencias: ["Usar frases curtas."],
    contexto: CONTEXTO_PADRAO,
    ...extra
  };
}
