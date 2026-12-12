import { lerNumero, type ErrosValidacao, type ResultadoValidacao } from "@/lib/validacao";
import { normalizarNumeroAngola } from "@/lib/whatsapp";
import { ANGULOS_OFERTA, type AnguloOferta, type Objecao, type Oferta } from "@/types";

/** Dados que o utilizador preenche. id e datas são geridos pelo sistema. */
export type DadosOferta = Omit<Oferta, "id" | "criadoEm" | "atualizadoEm">;

export const LIMITE_NOME_OFERTA = 120;
export const LIMITE_HEADLINE = 200;
export const LIMITE_TEXTO_OFERTA = 2_000;
export const LIMITE_MENSAGEM_WHATSAPP = 1_000;
export const MAXIMO_OBJECOES = 10;
export const MAXIMO_QUANTIDADE = 100;

function texto(valor: unknown): string {
  return typeof valor === "string" ? valor.trim() : "";
}

function lerBooleano(valor: unknown, padrao: boolean): boolean {
  if (typeof valor === "boolean") return valor;
  if (valor === "true" || valor === "on" || valor === "1") return true;
  if (valor === "false" || valor === "off" || valor === "0") return false;
  return padrao;
}

/** Aceita uma lista de { objecao, resposta } ou campos "objecoes.N.objecao"/"objecoes.N.resposta". */
function lerObjecoes(entrada: Record<string, unknown>, erros: ErrosValidacao): Objecao[] {
  let brutas: unknown[] = [];
  if (Array.isArray(entrada.objecoes)) {
    brutas = entrada.objecoes;
  } else {
    for (let i = 0; i < MAXIMO_OBJECOES + 1; i++) {
      if (`objecoes.${i}.objecao` in entrada || `objecoes.${i}.resposta` in entrada) {
        brutas.push({ objecao: entrada[`objecoes.${i}.objecao`], resposta: entrada[`objecoes.${i}.resposta`] });
      }
    }
  }

  const objecoes: Objecao[] = [];
  brutas.forEach((bruta, i) => {
    const registo = typeof bruta === "object" && bruta !== null ? (bruta as Record<string, unknown>) : {};
    const objecao = texto(registo.objecao);
    const resposta = texto(registo.resposta);
    if (!objecao && !resposta) return; // linha vazia: ignora-se
    if (!objecao) erros[`objecoes.${i}.objecao`] = "Escreva a objeção ou apague a linha.";
    else if (objecao.length > LIMITE_HEADLINE) erros[`objecoes.${i}.objecao`] = `Máximo de ${LIMITE_HEADLINE} caracteres.`;
    if (!resposta) erros[`objecoes.${i}.resposta`] = "Escreva a resposta a esta objeção.";
    else if (resposta.length > LIMITE_TEXTO_OFERTA) erros[`objecoes.${i}.resposta`] = "Texto demasiado longo.";
    objecoes.push({ objecao, resposta });
  });
  if (objecoes.length > MAXIMO_OBJECOES) erros.objecoes = `Máximo de ${MAXIMO_OBJECOES} objeções.`;
  return objecoes;
}

export function validarDadosOferta(entrada: Record<string, unknown>): ResultadoValidacao<DadosOferta> {
  const erros: ErrosValidacao = {};

  const produtoId = texto(entrada.produtoId);
  if (!produtoId) erros.produtoId = "Oferta sem produto.";

  const nome = texto(entrada.nome);
  if (!nome) erros.nome = "Dê um nome curto à oferta (ex.: Kit 2 · dor).";
  else if (nome.length > LIMITE_NOME_OFERTA) erros.nome = `Máximo de ${LIMITE_NOME_OFERTA} caracteres.`;

  const angulo = texto(entrada.angulo) as AnguloOferta;
  if (!ANGULOS_OFERTA.includes(angulo)) erros.angulo = "Escolha o ângulo: dor ou desejo.";

  const headline = texto(entrada.headline);
  if (!headline) erros.headline = "Escreva a headline.";
  else if (headline.length > LIMITE_HEADLINE) erros.headline = `Máximo de ${LIMITE_HEADLINE} caracteres.`;

  const promessa = texto(entrada.promessa);
  if (!promessa) erros.promessa = "Escreva a promessa da oferta.";
  else if (promessa.length > LIMITE_TEXTO_OFERTA) erros.promessa = "Texto demasiado longo.";

  const bonus = texto(entrada.bonus);
  if (bonus.length > LIMITE_TEXTO_OFERTA) erros.bonus = "Texto demasiado longo.";
  const garantia = texto(entrada.garantia);
  if (garantia.length > LIMITE_TEXTO_OFERTA) erros.garantia = "Texto demasiado longo.";

  const precoOferta = lerNumero(entrada.precoOferta);
  if (precoOferta === undefined || !Number.isFinite(precoOferta) || precoOferta <= 0) {
    erros.precoOferta = "Indique o preço da oferta (maior que zero).";
  }

  const quantidadeLida = lerNumero(entrada.quantidade) ?? 1;
  if (!Number.isInteger(quantidadeLida) || quantidadeLida < 1 || quantidadeLida > MAXIMO_QUANTIDADE) {
    erros.quantidade = `A quantidade deve ser um número inteiro entre 1 e ${MAXIMO_QUANTIDADE}.`;
  }

  const whatsappBruto = texto(entrada.whatsapp);
  const whatsapp = normalizarNumeroAngola(whatsappBruto);
  if (!whatsappBruto) erros.whatsapp = "Indique o número de WhatsApp que recebe os pedidos.";
  else if (!whatsapp) erros.whatsapp = "Número inválido. Use um móvel angolano: 9XX XXX XXX ou +244 9XX XXX XXX.";

  const mensagemWhatsapp = texto(entrada.mensagemWhatsapp);
  if (mensagemWhatsapp.length > LIMITE_MENSAGEM_WHATSAPP) {
    erros.mensagemWhatsapp = `Máximo de ${LIMITE_MENSAGEM_WHATSAPP} caracteres.`;
  }

  const pagamentoNaEntrega = lerBooleano(entrada.pagamentoNaEntrega, true);
  const objecoes = lerObjecoes(entrada, erros);

  if (Object.keys(erros).length > 0) return { ok: false, erros };

  return {
    ok: true,
    valor: {
      produtoId,
      nome,
      angulo,
      headline,
      promessa,
      ...(bonus && { bonus }),
      ...(garantia && { garantia }),
      precoOferta: precoOferta as number,
      quantidade: quantidadeLida,
      pagamentoNaEntrega,
      objecoes,
      whatsapp: whatsapp as string,
      ...(mensagemWhatsapp && { mensagemWhatsapp })
    }
  };
}

function dataValida(valor: unknown): valor is string {
  return typeof valor === "string" && !Number.isNaN(Date.parse(valor));
}

/** Valida uma oferta completa (com id e datas), por exemplo vinda de um ficheiro importado ou da base. */
export function validarOferta(entrada: unknown): ResultadoValidacao<Oferta> {
  if (typeof entrada !== "object" || entrada === null) return { ok: false, erros: { oferta: "Registo inválido." } };
  const registo = entrada as Record<string, unknown>;
  const resultado = validarDadosOferta(registo);
  const id = texto(registo.id);
  if (!id) return { ok: false, erros: { ...(resultado.ok ? {} : resultado.erros), id: "Oferta sem id." } };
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
