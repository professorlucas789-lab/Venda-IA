"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { gerarTextos } from "@/lib/copy";
import { formatarData, formatarKz, formatarPercent } from "@/lib/formatacao";
import { calcularEconomiaOferta, textoParaRevisao } from "@/lib/oferta";
import { detetarTermosRisco } from "@/lib/politicas-meta";
import { apagarOferta } from "@/lib/use-produtos";
import { formatarNumeroAngola, linkWhatsApp } from "@/lib/whatsapp";
import { BotaoCopiar } from "@/components/ui/botao-copiar";
import { AvisoMeta, ListaAlertas } from "@/components/ofertas/avisos";
import { TextosIA } from "@/components/ia/textos-ia";
import type { Oferta, Produto } from "@/types";

function BlocoTexto({ titulo, texto, testId }: { titulo: string; texto: string; testId: string }) {
  return (
    <div className="grid gap-2 rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <BotaoCopiar texto={texto} />
      </div>
      <p data-testid={testId} className="whitespace-pre-line break-words text-sm">
        {texto}
      </p>
    </div>
  );
}

export function FichaOferta({ produto, oferta }: { produto: Produto; oferta: Oferta }) {
  const router = useRouter();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const economia = calcularEconomiaOferta(produto, oferta);
  const textos = gerarTextos(produto, oferta);
  const termos = detetarTermosRisco(
    textoParaRevisao([...textos.headlines, textos.anuncioLongo, textos.mensagemWhatsapp, textos.guiaoObjecoes]),
    produto.tipo
  );
  const urlProduto = `/produtos/${encodeURIComponent(produto.id)}`;
  const infoproduto = produto.tipo === "infoproduto";

  async function apagar() {
    if (!window.confirm(`Apagar a oferta "${oferta.nome}"? Esta ação não pode ser desfeita.`)) return;
    setErro(null);
    setOcupado(true);
    try {
      await apagarOferta(oferta.id);
      router.push(urlProduto);
    } catch (e) {
      setErro((e as Error).message);
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-3">
        <Link href={urlProduto} className="text-sm font-semibold text-accent">
          ← {produto.nome}
        </Link>
        <div className="flex flex-wrap gap-2">
          <span className="rounded-full bg-panel-strong px-3 py-1 text-xs text-muted">
            {oferta.angulo === "dor" ? "Ângulo: dor" : "Ângulo: desejo"}
          </span>
        </div>
        <h1 className="break-words text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{oferta.nome}</h1>
        <p className="text-sm text-muted">
          Criada em {formatarData(oferta.criadoEm)} · atualizada em {formatarData(oferta.atualizadoEm)}
        </p>
      </header>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <ListaAlertas alertas={economia.alertas} />
        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted">Margem por venda</dt>
            <dd className="text-2xl font-semibold" data-testid="oferta-margem">
              {formatarKz(economia.margem)}
            </dd>
            <dd className="text-xs text-muted">{formatarPercent(economia.margemPercent)} do preço</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">CPA máximo</dt>
            <dd className="text-2xl font-semibold" data-testid="oferta-cpa">
              {formatarKz(economia.cpaMaximo)}
            </dd>
            <dd className="text-xs text-muted">Acima disto, cada venda dá prejuízo</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Preço da oferta</dt>
            <dd className="text-2xl font-semibold">{formatarKz(oferta.precoOferta)}</dd>
            <dd className="text-xs text-muted">
              {infoproduto
                ? `Comissão de ${produto.comissaoPercent}%`
                : `${oferta.quantidade} unidade(s) · custo total ${formatarKz(economia.custo)}`}
            </dd>
          </div>
        </dl>
      </section>

      <AvisoMeta termos={termos} />

      <section className="grid gap-4 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <div>
          <h2 className="text-lg font-semibold">Textos gerados</h2>
          <p className="mt-1 text-sm text-muted">Gerados por modelos a partir da oferta. Reveja antes de publicar.</p>
        </div>
        <div className="grid gap-2 rounded-2xl border border-border bg-background p-4">
          <h3 className="text-sm font-semibold">Headlines</h3>
          <ul className="grid gap-3" data-testid="headlines">
            {textos.headlines.map((h) => (
              <li key={h} className="flex flex-wrap items-start justify-between gap-2">
                <span className="min-w-0 flex-1 break-words text-sm">{h}</span>
                <BotaoCopiar texto={h} />
              </li>
            ))}
          </ul>
        </div>
        <BlocoTexto titulo="Anúncio curto" texto={textos.anuncioCurto} testId="anuncio-curto" />
        <BlocoTexto titulo="Anúncio longo" texto={textos.anuncioLongo} testId="anuncio-longo" />
        <BlocoTexto titulo="Mensagem inicial no WhatsApp" texto={textos.mensagemWhatsapp} testId="mensagem-whatsapp" />
        {textos.guiaoObjecoes ? (
          <BlocoTexto titulo="Guião de objeções" texto={textos.guiaoObjecoes} testId="guiao-objecoes" />
        ) : (
          <p className="text-sm text-muted">Sem objeções registadas. Edite a oferta para criar o guião de respostas.</p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-4 rounded-3xl border border-border bg-panel p-5 sm:p-6" data-testid="secao-textos-ia">
        <div>
          <h2 className="text-lg font-semibold">Textos com IA</h2>
          <p className="mt-1 text-sm text-muted">
            O Copywriter escreve e o Revisor verifica. Nada é publicado: aprova, pede correção ou rejeita.
          </p>
        </div>
        <TextosIA ofertaId={oferta.id} />
      </section>

      <section className="grid gap-3 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Link do WhatsApp</h2>
        <p className="text-sm text-muted">
          Número: {formatarNumeroAngola(oferta.whatsapp)}. Use este link no botão do anúncio ou na bio.
        </p>
        <a
          href={linkWhatsApp(oferta.whatsapp, textos.mensagemWhatsapp)}
          target="_blank"
          rel="noopener noreferrer"
          data-testid="link-whatsapp"
          className="inline-flex justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong sm:justify-self-start"
        >
          Abrir no WhatsApp ↗
        </a>
        <BotaoCopiar texto={linkWhatsApp(oferta.whatsapp, textos.mensagemWhatsapp)} rotulo="Copiar link" />
      </section>

      {erro && (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {erro}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href={`${urlProduto}/ofertas/${encodeURIComponent(oferta.id)}/editar`}
          className="inline-flex justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong"
        >
          Editar oferta
        </Link>
        <button
          type="button"
          onClick={() => void apagar()}
          disabled={ocupado}
          className="inline-flex justify-center rounded-full border border-red-500/50 px-5 py-3 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
        >
          Apagar oferta
        </button>
      </div>
    </div>
  );
}
