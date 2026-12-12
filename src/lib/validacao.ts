import { TAXA_ENTREGA_PADRAO } from "@/lib/analise";
import {
  CRITERIOS_AVALIADOS,
  ESTADOS_PRODUTO,
  TIPOS_PRODUTO,
  type Avaliacao,
  type EstadoProduto,
  type Nota,
  type Produto,
  type TipoProduto
} from "@/types";

/** Dados que o utilizador preenche. id e datas são geridos pelo sistema. */
export type DadosProduto = Omit<Produto, "id" | "criadoEm" | "atualizadoEm">;

export type ErrosValidacao = Partial<Record<string, string>>;

export type ResultadoValidacao<T> = { ok: true; valor: T } | { ok: false; erros: ErrosValidacao };

const LIMITE_TEXTO_CURTO = 120;
const LIMITE_TEXTO_LONGO = 2_000;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

/**
 * Aceita número ou texto no formato angolano: "15000", "15 000", "15.000" (milhares), "12,5" (decimal).
 * Devolve undefined se estiver vazio e NaN se não for um número.
 */
export function lerNumero(valor: unknown): number | undefined {
  if (typeof valor === "number") return valor;
  let limpo = texto(valor).replace(/\s/g, "");
  if (limpo === "") return undefined;
  // Pontos como separador de milhares: "15.000" ou "1.250.000,50".
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(limpo)) limpo = limpo.replace(/\./g, "");
  return Number(limpo.replace(",", "."));
}

function numeroValido(valor: number | undefined): valor is number {
  return valor !== undefined && Number.isFinite(valor);
}

function lerNota(valor: unknown): Nota | undefined {
  const numero = lerNumero(valor);
  return numero === 1 || numero === 2 || numero === 3 || numero === 4 || numero === 5 ? numero : undefined;
}

function urlValida(valor: string): boolean {
  try {
    const url = new URL(valor);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function validarDadosProduto(entrada: Record<string, unknown>): ResultadoValidacao<DadosProduto> {
  const erros: ErrosValidacao = {};

  const nome = texto(entrada.nome);
  if (!nome) erros.nome = "Indique o nome do produto.";
  else if (nome.length > LIMITE_TEXTO_CURTO) erros.nome = `Máximo de ${LIMITE_TEXTO_CURTO} caracteres.`;

  const tipo = texto(entrada.tipo) as TipoProduto;
  if (!TIPOS_PRODUTO.includes(tipo)) erros.tipo = "Escolha o tipo de produto.";

  const nicho = texto(entrada.nicho);
  if (!nicho) erros.nicho = "Indique o nicho.";
  else if (nicho.length > LIMITE_TEXTO_CURTO) erros.nicho = `Máximo de ${LIMITE_TEXTO_CURTO} caracteres.`;

  const linkFonte = texto(entrada.linkFonte);
  if (linkFonte && !urlValida(linkFonte)) erros.linkFonte = "Link inválido. Deve começar por http:// ou https://.";

  const precoVenda = lerNumero(entrada.precoVenda);
  if (!numeroValido(precoVenda) || precoVenda <= 0) erros.precoVenda = "Indique um preço de venda maior que zero.";

  let custoProduto: number | undefined;
  let custoEntrega: number | undefined;
  let taxaEntregaEfetiva: number | undefined;
  let comissaoPercent: number | undefined;

  if (tipo === "infoproduto") {
    comissaoPercent = lerNumero(entrada.comissaoPercent);
    if (!numeroValido(comissaoPercent) || comissaoPercent <= 0 || comissaoPercent > 100) {
      erros.comissaoPercent = "Indique a comissão, entre 0 e 100%.";
    }
  } else if (tipo === "fisico" || tipo === "suplemento") {
    custoProduto = lerNumero(entrada.custoProduto);
    if (!numeroValido(custoProduto) || custoProduto < 0) erros.custoProduto = "Indique o custo do produto (0 ou mais).";

    custoEntrega = lerNumero(entrada.custoEntrega);
    if (!numeroValido(custoEntrega) || custoEntrega < 0) erros.custoEntrega = "Indique o custo de entrega (0 ou mais).";

    taxaEntregaEfetiva = lerNumero(entrada.taxaEntregaEfetiva) ?? TAXA_ENTREGA_PADRAO;
    if (!numeroValido(taxaEntregaEfetiva) || taxaEntregaEfetiva <= 0 || taxaEntregaEfetiva > 100) {
      erros.taxaEntregaEfetiva = "A taxa de entrega efetiva deve estar entre 1 e 100%.";
    }
  }

  const promessaPrincipal = texto(entrada.promessaPrincipal);
  if (!promessaPrincipal) erros.promessaPrincipal = "Descreva a promessa principal numa frase.";
  else if (promessaPrincipal.length > LIMITE_TEXTO_LONGO) erros.promessaPrincipal = "Texto demasiado longo.";

  const publicoAlvo = texto(entrada.publicoAlvo);
  if (!publicoAlvo) erros.publicoAlvo = "Indique o público-alvo.";
  else if (publicoAlvo.length > LIMITE_TEXTO_LONGO) erros.publicoAlvo = "Texto demasiado longo.";

  const provas = texto(entrada.provas);
  if (provas.length > LIMITE_TEXTO_LONGO) erros.provas = "Texto demasiado longo.";
  const restricoes = texto(entrada.restricoes);
  if (restricoes.length > LIMITE_TEXTO_LONGO) erros.restricoes = "Texto demasiado longo.";

  const estadoBruto = texto(entrada.estado);
  const estado = (estadoBruto || "ideia") as EstadoProduto;
  if (!ESTADOS_PRODUTO.includes(estado)) erros.estado = "Estado inválido.";

  const avaliacaoBruta =
    typeof entrada.avaliacao === "object" && entrada.avaliacao !== null
      ? (entrada.avaliacao as Record<string, unknown>)
      : {};
  const avaliacao: Partial<Avaliacao> = {};
  for (const criterio of CRITERIOS_AVALIADOS) {
    // Nos infoprodutos o risco logístico não conta (peso 0); assume-se neutro se vier vazio.
    const bruto = avaliacaoBruta[criterio] ?? entrada[`avaliacao.${criterio}`];
    const nota = lerNota(bruto) ?? (criterio === "riscoLogistico" && tipo === "infoproduto" ? 3 : undefined);
    if (nota === undefined) erros[`avaliacao.${criterio}`] = "Escolha uma nota de 1 a 5.";
    else avaliacao[criterio] = nota;
  }

  if (Object.keys(erros).length > 0) return { ok: false, erros };

  return {
    ok: true,
    valor: {
      nome,
      tipo,
      nicho,
      ...(linkFonte && { linkFonte }),
      precoVenda: precoVenda as number,
      ...(custoProduto !== undefined && { custoProduto }),
      ...(custoEntrega !== undefined && { custoEntrega }),
      ...(taxaEntregaEfetiva !== undefined && { taxaEntregaEfetiva }),
      ...(comissaoPercent !== undefined && { comissaoPercent }),
      promessaPrincipal,
      publicoAlvo,
      ...(provas && { provas }),
      ...(restricoes && { restricoes }),
      estado,
      avaliacao: avaliacao as Avaliacao
    }
  };
}

function dataValida(valor: unknown): valor is string {
  return typeof valor === "string" && !Number.isNaN(Date.parse(valor));
}

/** Valida um produto completo (com id e datas), por exemplo vindo de um ficheiro importado. */
export function validarProduto(entrada: unknown): ResultadoValidacao<Produto> {
  if (typeof entrada !== "object" || entrada === null) {
    return { ok: false, erros: { produto: "Registo inválido." } };
  }
  const registo = entrada as Record<string, unknown>;
  const resultado = validarDadosProduto(registo);
  const id = texto(registo.id);
  if (!id) {
    return { ok: false, erros: { ...(resultado.ok ? {} : resultado.erros), id: "Registo sem id." } };
  }
  if (!resultado.ok) return resultado;

  const agora = new Date().toISOString();
  return {
    ok: true,
    valor: {
      id,
      ...resultado.valor,
      criadoEm: dataValida(registo.criadoEm) ? registo.criadoEm : agora,
      atualizadoEm: dataValida(registo.atualizadoEm) ? registo.atualizadoEm : agora
    }
  };
}
