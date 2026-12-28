import { formatarKz } from "@/lib/formatacao";
import type { Oferta, Produto } from "@/types";

/**
 * Geração de textos por MODELOS (Bloco 5A, sem IA).
 * Determinístico: os mesmos dados dão sempre os mesmos textos (testável e previsível).
 * O resultado é um ponto de partida: o utilizador revê e ajusta antes de publicar.
 */

export type TextosOferta = {
  headlines: string[];
  anuncioCurto: string;
  anuncioLongo: string;
  mensagemWhatsapp: string;
  guiaoObjecoes: string;
};

export type ProdutoCopy = Pick<Produto, "nome" | "tipo" | "publicoAlvo">;
export type OfertaCopy = Pick<
  Oferta,
  "nome" | "angulo" | "headline" | "promessa" | "bonus" | "garantia" | "precoOferta" | "quantidade" | "pagamentoNaEntrega" | "objecoes" | "mensagemWhatsapp"
>;

/** Tira espaços e pontuação final para poder encaixar a frase noutra. */
function frase(texto: string): string {
  return texto.trim().replace(/[\s.!;:,]+$/u, "");
}

function minusculaInicial(texto: string): string {
  return texto ? texto.charAt(0).toLocaleLowerCase("pt") + texto.slice(1) : texto;
}

function precoTexto(produto: ProdutoCopy, oferta: OfertaCopy): string {
  const preco = formatarKz(oferta.precoOferta);
  return produto.tipo !== "infoproduto" && oferta.quantidade > 1 ? `${oferta.quantidade} unidades por ${preco}` : preco;
}

/**
 * Linha de entrega ou acesso; null quando não há nada a dizer.
 * Nunca promete rapidez, prazo, cobertura nem gratuitidade: a oferta não tem esses dados.
 */
function linhaEntrega(produto: ProdutoCopy, oferta: OfertaCopy): string | null {
  if (produto.tipo === "infoproduto") return "Acesso imediato depois do pagamento.";
  return oferta.pagamentoNaEntrega ? "Com pagamento só na entrega." : null;
}

export function gerarHeadlines(produto: ProdutoCopy, oferta: OfertaCopy): string[] {
  const promessa = frase(oferta.promessa);
  const candidatas = [
    frase(oferta.headline),
    `${produto.nome}: ${minusculaInicial(promessa)}`,
    oferta.angulo === "dor" ? `Chega de sofrer. ${promessa}` : `Imagine: ${minusculaInicial(promessa)}`,
    `Para ${minusculaInicial(frase(produto.publicoAlvo))}: ${minusculaInicial(promessa)}`,
    `${produto.nome} por ${precoTexto(produto, oferta)}`
  ];
  // Sem repetidas, mantendo a ordem.
  return [...new Set(candidatas.filter(Boolean))];
}

export function gerarTextos(produto: ProdutoCopy, oferta: OfertaCopy): TextosOferta {
  const headlines = gerarHeadlines(produto, oferta);
  const promessa = frase(oferta.promessa);
  const entrega = linhaEntrega(produto, oferta);
  const preco = precoTexto(produto, oferta);

  const anuncioCurto = [
    headlines[0],
    "",
    `${promessa}.`,
    `${produto.nome}: ${preco}.`,
    ...(entrega ? [entrega] : []),
    "👉 Toque em \"Enviar mensagem\" e faça já o seu pedido."
  ].join("\n");

  const abertura =
    oferta.angulo === "dor"
      ? `Sabemos como é difícil. Se é ${minusculaInicial(frase(produto.publicoAlvo))}, isto foi pensado para si.`
      : `Se é ${minusculaInicial(frase(produto.publicoAlvo))}, este é o passo que faltava.`;

  const anuncioLongo = [
    headlines[0],
    "",
    abertura,
    "",
    `✅ ${promessa}.`,
    ...(oferta.bonus ? [`🎁 Bónus: ${frase(oferta.bonus)}.`] : []),
    ...(oferta.garantia ? [`🛡️ Garantia: ${frase(oferta.garantia)}.`] : []),
    "",
    `💰 ${produto.nome}: ${preco}.`,
    ...(entrega ? [`🚚 ${entrega}`] : []),
    "",
    "👉 Toque em \"Enviar mensagem\" e fale connosco no WhatsApp. Respondemos rápido."
  ].join("\n");

  const mensagemWhatsapp =
    oferta.mensagemWhatsapp?.trim() || `Olá! Vi o anúncio do ${produto.nome} (${oferta.nome}, ${preco}) e quero fazer o pedido.`;

  const guiaoObjecoes = oferta.objecoes.length
    ? oferta.objecoes.map((o) => `❓ "${frase(o.objecao)}"\n✅ ${o.resposta.trim()}`).join("\n\n")
    : "";

  return { headlines, anuncioCurto, anuncioLongo, mensagemWhatsapp, guiaoObjecoes };
}
