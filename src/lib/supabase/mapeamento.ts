import { validarProduto, type ResultadoValidacao } from "@/lib/validacao";
import { validarOferta } from "@/lib/validacao-oferta";
import type { Oferta, Produto } from "@/types";

/** Linha da tabela public.produtos (ver supabase/migrations). */
export type LinhaProduto = {
  id: string;
  nome: string;
  tipo: string;
  nicho: string;
  link_fonte: string | null;
  preco_venda: number | string;
  custo_produto: number | string | null;
  custo_entrega: number | string | null;
  comissao_percent: number | string | null;
  taxa_entrega_efetiva: number | string | null;
  promessa_principal: string;
  publico_alvo: string;
  provas: string | null;
  restricoes: string | null;
  estado: string;
  avaliacao: unknown;
  criado_em: string;
  atualizado_em: string;
};

/** Colunas pedidas à base. user_id fica de fora: é definido pela base (auth.uid()). */
export const COLUNAS_PRODUTO =
  "id,nome,tipo,nicho,link_fonte,preco_venda,custo_produto,custo_entrega,comissao_percent,taxa_entrega_efetiva,promessa_principal,publico_alvo,provas,restricoes,estado,avaliacao,criado_em,atualizado_em";

export function produtoParaLinha(produto: Produto): LinhaProduto {
  return {
    id: produto.id,
    nome: produto.nome,
    tipo: produto.tipo,
    nicho: produto.nicho,
    link_fonte: produto.linkFonte ?? null,
    preco_venda: produto.precoVenda,
    custo_produto: produto.custoProduto ?? null,
    custo_entrega: produto.custoEntrega ?? null,
    comissao_percent: produto.comissaoPercent ?? null,
    taxa_entrega_efetiva: produto.taxaEntregaEfetiva ?? null,
    promessa_principal: produto.promessaPrincipal,
    publico_alvo: produto.publicoAlvo,
    provas: produto.provas ?? null,
    restricoes: produto.restricoes ?? null,
    estado: produto.estado,
    avaliacao: produto.avaliacao,
    criado_em: produto.criadoEm,
    atualizado_em: produto.atualizadoEm
  };
}

/** Converte e valida. Números "numeric" podem chegar como texto; a validação trata disso. */
export function linhaParaProduto(linha: LinhaProduto): ResultadoValidacao<Produto> {
  const resultado = validarProduto({
    id: linha.id,
    nome: linha.nome,
    tipo: linha.tipo,
    nicho: linha.nicho,
    linkFonte: linha.link_fonte ?? undefined,
    precoVenda: linha.preco_venda,
    custoProduto: linha.custo_produto ?? undefined,
    custoEntrega: linha.custo_entrega ?? undefined,
    comissaoPercent: linha.comissao_percent ?? undefined,
    taxaEntregaEfetiva: linha.taxa_entrega_efetiva ?? undefined,
    promessaPrincipal: linha.promessa_principal,
    publicoAlvo: linha.publico_alvo,
    provas: linha.provas ?? undefined,
    restricoes: linha.restricoes ?? undefined,
    estado: linha.estado,
    avaliacao: linha.avaliacao,
    criadoEm: linha.criado_em,
    atualizadoEm: linha.atualizado_em
  });
  if (!resultado.ok) return resultado;
  // O Postgres devolve "2026-12-12T10:00:00+00:00"; normaliza-se para o formato da app (…Z),
  // para que ordenar por data como texto continue correto.
  return {
    ok: true,
    valor: {
      ...resultado.valor,
      criadoEm: new Date(resultado.valor.criadoEm).toISOString(),
      atualizadoEm: new Date(resultado.valor.atualizadoEm).toISOString()
    }
  };
}

// ——— Ofertas ———

/** Linha da tabela public.ofertas (ver supabase/migrations). */
export type LinhaOferta = {
  id: string;
  produto_id: string;
  nome: string;
  angulo: string;
  headline: string;
  promessa: string;
  bonus: string | null;
  garantia: string | null;
  preco_oferta: number | string;
  quantidade: number;
  pagamento_na_entrega: boolean;
  objecoes: unknown;
  whatsapp: string;
  mensagem_whatsapp: string | null;
  criado_em: string;
  atualizado_em: string;
};

export const COLUNAS_OFERTA =
  "id,produto_id,nome,angulo,headline,promessa,bonus,garantia,preco_oferta,quantidade,pagamento_na_entrega,objecoes,whatsapp,mensagem_whatsapp,criado_em,atualizado_em";

export function ofertaParaLinha(oferta: Oferta): LinhaOferta {
  return {
    id: oferta.id,
    produto_id: oferta.produtoId,
    nome: oferta.nome,
    angulo: oferta.angulo,
    headline: oferta.headline,
    promessa: oferta.promessa,
    bonus: oferta.bonus ?? null,
    garantia: oferta.garantia ?? null,
    preco_oferta: oferta.precoOferta,
    quantidade: oferta.quantidade,
    pagamento_na_entrega: oferta.pagamentoNaEntrega,
    objecoes: oferta.objecoes,
    whatsapp: oferta.whatsapp,
    mensagem_whatsapp: oferta.mensagemWhatsapp ?? null,
    criado_em: oferta.criadoEm,
    atualizado_em: oferta.atualizadoEm
  };
}

export function linhaParaOferta(linha: LinhaOferta): ResultadoValidacao<Oferta> {
  const resultado = validarOferta({
    id: linha.id,
    produtoId: linha.produto_id,
    nome: linha.nome,
    angulo: linha.angulo,
    headline: linha.headline,
    promessa: linha.promessa,
    bonus: linha.bonus ?? undefined,
    garantia: linha.garantia ?? undefined,
    precoOferta: linha.preco_oferta,
    quantidade: linha.quantidade,
    pagamentoNaEntrega: linha.pagamento_na_entrega,
    objecoes: linha.objecoes,
    whatsapp: linha.whatsapp,
    mensagemWhatsapp: linha.mensagem_whatsapp ?? undefined,
    criadoEm: linha.criado_em,
    atualizadoEm: linha.atualizado_em
  });
  if (!resultado.ok) return resultado;
  return {
    ok: true,
    valor: {
      ...resultado.valor,
      criadoEm: new Date(resultado.valor.criadoEm).toISOString(),
      atualizadoEm: new Date(resultado.valor.atualizadoEm).toISOString()
    }
  };
}

/** Traduz erros do Supabase/rede para mensagens claras em português. */
export function mensagemDeErro(erro: unknown): string {
  const texto = erro instanceof Error ? erro.message : typeof erro === "object" && erro && "message" in erro ? String((erro as { message: unknown }).message) : String(erro);
  const codigo = typeof erro === "object" && erro && "code" in erro ? String((erro as { code: unknown }).code) : "";

  if (/failed to fetch|network|load failed|fetch failed|timeout|ERR_INTERNET/i.test(texto)) {
    return "Sem ligação ao servidor. Verifique a internet e tente outra vez.";
  }
  if (codigo === "PGRST301" || /jwt|not authenticated|session/i.test(texto)) {
    return "A sessão expirou. Entre outra vez para continuar.";
  }
  if (codigo === "42501" || /row-level security/i.test(texto)) {
    return "Sem permissão para esta operação. Entre outra vez com a sua conta.";
  }
  if (codigo === "23514") {
    return "A base de dados rejeitou os valores (fora dos limites permitidos). Reveja os números do produto.";
  }
  return `Erro inesperado: ${texto}`;
}
