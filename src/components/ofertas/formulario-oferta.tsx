"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { formatarKz, formatarPercent } from "@/lib/formatacao";
import { calcularEconomiaOferta, textoParaRevisao } from "@/lib/oferta";
import { detetarTermosRisco } from "@/lib/politicas-meta";
import { atualizarOferta, criarOferta } from "@/lib/use-produtos";
import { lerNumero, type ErrosValidacao } from "@/lib/validacao";
import {
  LIMITE_HEADLINE,
  LIMITE_MENSAGEM_WHATSAPP,
  LIMITE_NOME_OFERTA,
  MAXIMO_OBJECOES,
  validarDadosOferta
} from "@/lib/validacao-oferta";
import { formatarNumeroAngola } from "@/lib/whatsapp";
import { Campo, estiloCampo } from "@/components/ui/campo";
import { AvisoMeta, ListaAlertas } from "@/components/ofertas/avisos";
import { ANGULOS_OFERTA, type Objecao, type Oferta, type Produto } from "@/types";

type Campos = Record<string, string>;

const ROTULOS_ANGULO = { dor: "Dor (resolver um problema)", desejo: "Desejo (conquistar algo)" } as const;

function camposIniciais(produto: Produto, oferta?: Oferta, whatsappSugerido?: string): Campos {
  return {
    nome: oferta?.nome ?? "",
    angulo: oferta?.angulo ?? "dor",
    headline: oferta?.headline ?? "",
    promessa: oferta?.promessa ?? produto.promessaPrincipal,
    bonus: oferta?.bonus ?? "",
    garantia: oferta?.garantia ?? "",
    precoOferta: String(oferta?.precoOferta ?? produto.precoVenda),
    quantidade: String(oferta?.quantidade ?? 1),
    whatsapp: oferta ? formatarNumeroAngola(oferta.whatsapp) : whatsappSugerido ? formatarNumeroAngola(whatsappSugerido) : "",
    mensagemWhatsapp: oferta?.mensagemWhatsapp ?? ""
  };
}

export function FormularioOferta({
  produto,
  oferta,
  whatsappSugerido
}: {
  produto: Produto;
  oferta?: Oferta;
  whatsappSugerido?: string;
}) {
  const router = useRouter();
  const [campos, setCampos] = useState<Campos>(() => camposIniciais(produto, oferta, whatsappSugerido));
  const [pagamentoNaEntrega, setPagamentoNaEntrega] = useState(oferta?.pagamentoNaEntrega ?? true);
  const [objecoes, setObjecoes] = useState<Objecao[]>(() => oferta?.objecoes.map((o) => ({ ...o })) ?? []);
  const [erros, setErros] = useState<ErrosValidacao>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [aGuardar, setAGuardar] = useState(false);

  const infoproduto = produto.tipo === "infoproduto";
  const urlProduto = `/produtos/${encodeURIComponent(produto.id)}`;

  // Pré-visualização: economia (assim que o preço é válido) e termos de risco (sempre).
  const preco = lerNumero(campos.precoOferta);
  const quantidade = infoproduto ? 1 : lerNumero(campos.quantidade);
  const economia =
    preco !== undefined && preco > 0 && quantidade !== undefined && Number.isInteger(quantidade) && quantidade >= 1
      ? calcularEconomiaOferta(produto, { precoOferta: preco, quantidade })
      : null;
  const termos = detetarTermosRisco(
    textoParaRevisao([
      campos.headline,
      campos.promessa,
      campos.bonus,
      campos.garantia,
      campos.mensagemWhatsapp,
      ...objecoes.flatMap((o) => [o.objecao, o.resposta])
    ]),
    produto.tipo
  );

  function limparErro(nome: string) {
    if (erros[nome]) setErros((atual) => ({ ...atual, [nome]: undefined }));
  }

  function alterar(nome: string, valor: string) {
    setCampos((atual) => ({ ...atual, [nome]: valor }));
    limparErro(nome);
  }

  function propsTexto(nome: string) {
    return {
      id: nome,
      name: nome,
      value: campos[nome],
      onChange: (e: { target: { value: string } }) => alterar(nome, e.target.value),
      "aria-invalid": Boolean(erros[nome]),
      "aria-describedby": erros[nome] ? `${nome}-erro` : undefined,
      className: estiloCampo
    };
  }

  function propsNumero(nome: string) {
    return { ...propsTexto(nome), inputMode: "decimal" as const, autoComplete: "off" };
  }

  function alterarObjecao(indice: number, campo: keyof Objecao, valor: string) {
    setObjecoes((atual) => atual.map((o, i) => (i === indice ? { ...o, [campo]: valor } : o)));
    limparErro(`objecoes.${indice}.${campo}`);
  }

  function removerObjecao(indice: number) {
    setObjecoes((atual) => atual.filter((_, i) => i !== indice));
    // Os índices mudam: os erros antigos das objeções deixam de fazer sentido.
    setErros((atual) => Object.fromEntries(Object.entries(atual).filter(([chave]) => !chave.startsWith("objecoes"))));
  }

  async function submeter(evento: FormEvent) {
    evento.preventDefault();
    setErroGeral(null);
    const resultado = validarDadosOferta({
      ...campos,
      quantidade: infoproduto ? "1" : campos.quantidade,
      produtoId: produto.id,
      pagamentoNaEntrega: infoproduto ? false : pagamentoNaEntrega,
      objecoes
    });
    if (!resultado.ok) {
      setErros(resultado.erros);
      const primeiro = Object.keys(resultado.erros)[0];
      document.getElementById(primeiro)?.focus();
      return;
    }
    if (calcularEconomiaOferta(produto, resultado.valor).margem <= 0) {
      setErroGeral("Esta oferta dá prejuízo em cada venda. Aumente o preço ou reduza a quantidade antes de guardar.");
      document.getElementById("precoOferta")?.focus();
      return;
    }
    setAGuardar(true);
    try {
      if (oferta) {
        await atualizarOferta(oferta.id, resultado.valor);
        router.push(`${urlProduto}/ofertas/${encodeURIComponent(oferta.id)}`);
      } else {
        const nova = await criarOferta(resultado.valor);
        router.push(`${urlProduto}/ofertas/${encodeURIComponent(nova.id)}`);
      }
    } catch (erro) {
      // Os campos ficam como estavam: o utilizador só tem de tentar outra vez.
      setErroGeral((erro as Error).message);
      setAGuardar(false);
    }
  }

  return (
    <form onSubmit={submeter} noValidate className="grid gap-8">
      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Oferta</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo nome="nome" rotulo="Nome da oferta *" erro={erros.nome} ajuda="Para a distinguir das outras. Ex.: Kit 2 · dor">
            <input {...propsTexto("nome")} maxLength={LIMITE_NOME_OFERTA} />
          </Campo>
          <Campo nome="angulo" rotulo="Ângulo *" erro={erros.angulo}>
            <select {...propsTexto("angulo")}>
              {ANGULOS_OFERTA.map((a) => (
                <option key={a} value={a}>
                  {ROTULOS_ANGULO[a]}
                </option>
              ))}
            </select>
          </Campo>
        </div>
        <Campo nome="headline" rotulo="Headline *" erro={erros.headline} ajuda="A frase principal do anúncio">
          <input {...propsTexto("headline")} maxLength={LIMITE_HEADLINE} />
        </Campo>
        <Campo nome="promessa" rotulo="Promessa *" erro={erros.promessa} ajuda="O resultado que o cliente vai ter">
          <textarea {...propsTexto("promessa")} rows={2} />
        </Campo>
        <Campo nome="bonus" rotulo="Bónus" erro={erros.bonus}>
          <textarea {...propsTexto("bonus")} rows={2} />
        </Campo>
        <Campo nome="garantia" rotulo="Garantia" erro={erros.garantia}>
          <textarea {...propsTexto("garantia")} rows={2} />
        </Campo>
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Preço (em Kz)</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <Campo
            nome="precoOferta"
            rotulo="Preço da oferta *"
            erro={erros.precoOferta}
            ajuda={`Preço normal do produto: ${formatarKz(produto.precoVenda)}`}
          >
            <input {...propsNumero("precoOferta")} />
          </Campo>
          {!infoproduto && (
            <Campo nome="quantidade" rotulo="Unidades incluídas *" erro={erros.quantidade} ajuda="Ex.: 2 num kit «compre 2»">
              <input {...propsNumero("quantidade")} inputMode="numeric" />
            </Campo>
          )}
        </div>
        {!infoproduto && (
          <label className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              id="pagamentoNaEntrega"
              checked={pagamentoNaEntrega}
              onChange={(e) => setPagamentoNaEntrega(e.target.checked)}
              className="h-5 w-5 accent-[var(--color-accent)]"
            />
            Pagamento na entrega (aparece nos textos)
          </label>
        )}
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">WhatsApp</h2>
        <Campo
          nome="whatsapp"
          rotulo="Número que recebe os pedidos *"
          erro={erros.whatsapp}
          ajuda="Móvel angolano: 923 456 789 ou +244 923 456 789"
        >
          <input {...propsTexto("whatsapp")} type="tel" inputMode="tel" autoComplete="tel" placeholder="+244 9XX XXX XXX" />
        </Campo>
        <Campo
          nome="mensagemWhatsapp"
          rotulo="Mensagem inicial do cliente"
          erro={erros.mensagemWhatsapp}
          ajuda="Opcional. Se ficar vazia, o VendaFlow escreve uma."
        >
          <textarea {...propsTexto("mensagemWhatsapp")} rows={2} maxLength={LIMITE_MENSAGEM_WHATSAPP} />
        </Campo>
      </section>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Objeções</h2>
          <p className="mt-1 text-sm text-muted">O que os clientes costumam dizer antes de comprar, e a sua resposta.</p>
        </div>
        {objecoes.map((objecao, i) => (
          <fieldset key={i} className="grid min-w-0 gap-3 rounded-2xl border border-border p-4">
            <legend className="px-1 text-sm font-medium">Objeção {i + 1}</legend>
            <Campo nome={`objecoes.${i}.objecao`} rotulo="Objeção" erro={erros[`objecoes.${i}.objecao`]}>
              <input
                id={`objecoes.${i}.objecao`}
                value={objecao.objecao}
                onChange={(e) => alterarObjecao(i, "objecao", e.target.value)}
                aria-invalid={Boolean(erros[`objecoes.${i}.objecao`])}
                maxLength={LIMITE_HEADLINE}
                placeholder="Ex.: É caro"
                className={estiloCampo}
              />
            </Campo>
            <Campo nome={`objecoes.${i}.resposta`} rotulo="Resposta" erro={erros[`objecoes.${i}.resposta`]}>
              <textarea
                id={`objecoes.${i}.resposta`}
                value={objecao.resposta}
                onChange={(e) => alterarObjecao(i, "resposta", e.target.value)}
                aria-invalid={Boolean(erros[`objecoes.${i}.resposta`])}
                rows={2}
                className={estiloCampo}
              />
            </Campo>
            <button type="button" onClick={() => removerObjecao(i)} className="justify-self-start text-sm font-semibold text-red-300">
              Remover objeção
            </button>
          </fieldset>
        ))}
        {erros.objecoes && <p className="text-xs text-red-300">{erros.objecoes}</p>}
        {objecoes.length < MAXIMO_OBJECOES ? (
          <button
            type="button"
            onClick={() => setObjecoes((atual) => [...atual, { objecao: "", resposta: "" }])}
            className="justify-self-start rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-panel-strong"
          >
            + Adicionar objeção
          </button>
        ) : (
          <p className="text-xs text-muted">Máximo de {MAXIMO_OBJECOES} objeções.</p>
        )}
      </section>

      {(economia || termos.length > 0) && (
        <section aria-live="polite" className="grid gap-4 rounded-3xl border border-accent/40 bg-accent/5 p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Pré-visualização</h2>
          {economia && (
            <>
              <dl className="grid gap-3 text-sm sm:grid-cols-3">
                <div>
                  <dt className="text-muted">Margem por venda</dt>
                  <dd className="text-lg font-semibold" data-testid="previa-margem">
                    {formatarKz(economia.margem)}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">CPA máximo</dt>
                  <dd className="text-lg font-semibold" data-testid="previa-cpa">
                    {formatarKz(economia.cpaMaximo)}
                  </dd>
                </div>
                {!infoproduto && (
                  <div>
                    <dt className="text-muted">Por unidade</dt>
                    <dd className="text-lg font-semibold">{formatarKz(economia.precoPorUnidade)}</dd>
                    {economia.descontoPorUnidade > 0 && (
                      <dd className="text-xs text-muted">{formatarPercent(economia.descontoPorUnidade)} abaixo do preço normal</dd>
                    )}
                  </div>
                )}
              </dl>
              <ListaAlertas alertas={economia.alertas} />
            </>
          )}
          <AvisoMeta termos={termos} />
        </section>
      )}

      {erroGeral && (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {erroGeral}
        </p>
      )}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Link
          href={oferta ? `${urlProduto}/ofertas/${encodeURIComponent(oferta.id)}` : urlProduto}
          className="inline-flex justify-center rounded-full border border-border px-5 py-3 text-sm font-semibold hover:bg-panel"
        >
          Cancelar
        </Link>
        <button
          type="submit"
          disabled={aGuardar}
          className="inline-flex justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong disabled:opacity-50"
        >
          {aGuardar ? "A guardar…" : oferta ? "Guardar alterações" : "Criar oferta"}
        </button>
      </div>
    </form>
  );
}

