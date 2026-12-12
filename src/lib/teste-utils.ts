import type { Avaliacao, Oferta, Produto } from "@/types";

/** Avaliação neutra (todas as notas a 3), para os testes. */
export const AVALIACAO_NEUTRA: Avaliacao = {
  procura: 3,
  dor: 3,
  criativo: 3,
  concorrencia: 3,
  riscoPoliticas: 3,
  riscoLogistico: 3
};

/** Cria um produto válido para testes, com os campos alterados em `alteracoes`. */
export function produtoDeTeste(alteracoes: Partial<Produto> = {}): Produto {
  return {
    id: "p1",
    nome: "Produto de teste",
    tipo: "fisico",
    nicho: "casa",
    precoVenda: 15_000,
    custoProduto: 5_000,
    custoEntrega: 2_000,
    taxaEntregaEfetiva: 70,
    promessaPrincipal: "Resolve um problema",
    publicoAlvo: "Adultos em Luanda",
    estado: "ideia",
    avaliacao: AVALIACAO_NEUTRA,
    criadoEm: "2026-12-01T10:00:00.000Z",
    atualizadoEm: "2026-12-01T10:00:00.000Z",
    ...alteracoes
  };
}

/** Cria uma oferta válida para testes, ligada ao produto "p1". */
export function ofertaDeTeste(alteracoes: Partial<Oferta> = {}): Oferta {
  return {
    id: "o1",
    produtoId: "p1",
    nome: "Kit 2 · dor",
    angulo: "dor",
    headline: "Acabe com o cabelo armado",
    promessa: "Cabelo liso em 5 minutos, sem salão.",
    precoOferta: 25_000,
    quantidade: 2,
    pagamentoNaEntrega: true,
    objecoes: [{ objecao: "É caro", resposta: "Sai mais barato do que 2 idas ao salão." }],
    whatsapp: "244923456789",
    criadoEm: "2026-12-01T10:00:00.000Z",
    atualizadoEm: "2026-12-01T10:00:00.000Z",
    ...alteracoes
  };
}
