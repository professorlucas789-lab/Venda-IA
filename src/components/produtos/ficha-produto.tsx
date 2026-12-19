"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { analisarProduto } from "@/lib/analise";
import { formatarData, formatarKz, formatarPercent, ROTULOS_CRITERIO, ROTULOS_ESTADO } from "@/lib/formatacao";
import { apagarProduto, mudarEstado, useProdutos } from "@/lib/use-produtos";
import { EstadoArmazenamentoAviso } from "@/components/ui/estado-armazenamento";
import { SeloDecisao, SeloScore, SeloTipo } from "@/components/ui/selos";
import { SecaoOfertas } from "@/components/ofertas/secao-ofertas";
import { ESTADOS_PRODUTO, type CriterioScore, type EstadoProduto } from "@/types";

function Detalhe({ rotulo, valor }: { rotulo: string; valor?: string }) {
  if (!valor) return null;
  return (
    <div className="min-w-0">
      <dt className="text-sm text-muted">{rotulo}</dt>
      <dd className="mt-1 whitespace-pre-line break-words">{valor}</dd>
    </div>
  );
}

export function FichaProduto({ id }: { id: string }) {
  const router = useRouter();
  const armazenamento = useProdutos();
  const [erro, setErro] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  if (armazenamento.estado !== "pronto") return <EstadoArmazenamentoAviso estado={armazenamento} />;

  const produto = armazenamento.produtos.find((p) => p.id === id);
  if (!produto) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-10 text-center">
        <p className="font-semibold">Produto não encontrado.</p>
        <p className="mt-2 text-sm text-muted">Pode ter sido apagado noutro dispositivo.</p>
        <Link href="/produtos" className="mt-4 inline-block text-sm font-semibold text-accent">
          Voltar à lista
        </Link>
      </div>
    );
  }

  const ofertas = armazenamento.ofertas.filter((o) => o.produtoId === produto.id);
  const analise = analisarProduto(produto);
  const criterios = (Object.keys(analise.pesos) as CriterioScore[]).filter((c) => analise.pesos[c] > 0);
  const temCustosFisicos = produto.tipo !== "infoproduto";

  async function executar(acao: () => Promise<void>) {
    setErro(null);
    setOcupado(true);
    try {
      await acao();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="grid gap-6">
      <header className="grid gap-4">
        <div className="flex flex-wrap gap-2">
          <SeloTipo tipo={produto.tipo} />
          <span className="rounded-full bg-panel-strong px-3 py-1 text-xs text-muted">{produto.nicho}</span>
        </div>
        <h1 className="break-words text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">{produto.nome}</h1>
        <p className="text-sm text-muted">
          Registado em {formatarData(produto.criadoEm)} · atualizado em {formatarData(produto.atualizadoEm)}
        </p>
      </header>

      <section className="grid gap-5 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <SeloScore score={analise.score} decisao={analise.decisao} />
          <div>
            <p className="text-sm text-muted">Decisão sugerida</p>
            <SeloDecisao decisao={analise.decisao} />
          </div>
        </div>

        {analise.alertas.map((alerta) => (
          <p
            key={alerta.mensagem}
            role="alert"
            className={`rounded-2xl border p-4 text-sm ${
              alerta.tipo === "bloqueio"
                ? "border-red-500/40 bg-red-500/10 text-red-300"
                : "border-amber-400/40 bg-amber-400/10 text-amber-200"
            }`}
          >
            {alerta.tipo === "bloqueio" ? "⛔ " : "⚠ "}
            {alerta.mensagem}
          </p>
        ))}

        <dl className="grid gap-4 sm:grid-cols-3">
          <div>
            <dt className="text-sm text-muted">Margem por venda</dt>
            <dd className="text-2xl font-semibold">{formatarKz(analise.margem)}</dd>
            <dd className="text-xs text-muted">{formatarPercent(analise.margemPercent)} do preço</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">CPA máximo</dt>
            <dd className="text-2xl font-semibold">{formatarKz(analise.cpaMaximo)}</dd>
            <dd className="text-xs text-muted">Acima disto, cada venda dá prejuízo</dd>
          </div>
          <div>
            <dt className="text-sm text-muted">Preço de venda</dt>
            <dd className="text-2xl font-semibold">{formatarKz(produto.precoVenda)}</dd>
            <dd className="text-xs text-muted">
              {temCustosFisicos
                ? `Custo ${formatarKz(produto.custoProduto ?? 0)} + entrega ${formatarKz(produto.custoEntrega ?? 0)} · ${produto.taxaEntregaEfetiva}% pagos`
                : `Comissão de ${produto.comissaoPercent}%`}
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Composição do score</h2>
        <ul className="mt-4 grid gap-3">
          {criterios.map((criterio) => (
            <li key={criterio} className="grid gap-1">
              <div className="flex justify-between gap-3 text-sm">
                <span>
                  {ROTULOS_CRITERIO[criterio]}{" "}
                  <span className="text-muted">({formatarPercent(analise.pesos[criterio])})</span>
                </span>
                <span className="font-semibold tabular-nums">{analise.notas[criterio]}/5</span>
              </div>
              <div className="h-2 rounded-full bg-background">
                <div className="h-2 rounded-full bg-accent" style={{ width: `${(analise.notas[criterio] / 5) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <h2 className="text-lg font-semibold">Oferta</h2>
        <dl className="mt-4 grid gap-4">
          <Detalhe rotulo="Promessa principal" valor={produto.promessaPrincipal} />
          <Detalhe rotulo="Público-alvo" valor={produto.publicoAlvo} />
          <Detalhe rotulo="Provas" valor={produto.provas} />
          <Detalhe rotulo="Restrições" valor={produto.restricoes} />
        </dl>
        {produto.linkFonte && (
          <a
            href={produto.linkFonte}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-block break-all text-sm text-accent"
          >
            Abrir fonte ↗
          </a>
        )}
      </section>

      <SecaoOfertas produto={produto} ofertas={ofertas} />

      <section className="grid gap-4 rounded-3xl border border-border bg-panel p-5 sm:p-6">
        <label htmlFor="estado" className="text-lg font-semibold">
          Estado
        </label>
        <select
          id="estado"
          value={produto.estado}
          disabled={ocupado}
          onChange={(e) =>
            void executar(async () => {
              await mudarEstado(produto.id, e.target.value as EstadoProduto);
            })
          }
          className="w-full rounded-xl border border-border bg-background px-4 py-3 text-base outline-none focus:border-accent sm:max-w-xs"
        >
          {ESTADOS_PRODUTO.map((e) => (
            <option key={e} value={e}>
              {ROTULOS_ESTADO[e]}
            </option>
          ))}
        </select>
      </section>

      {erro && (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          {erro}
        </p>
      )}

      <div className="flex flex-col gap-3 sm:flex-row">
        <Link
          href={`/produtos/${produto.id}/editar`}
          className="inline-flex justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong"
        >
          Editar
        </Link>
        <button
          type="button"
          onClick={() => {
            const aviso =
              ofertas.length > 0
                ? `Apagar "${produto.nome}" e as suas ${ofertas.length} oferta(s)? Esta ação não pode ser desfeita.`
                : `Apagar "${produto.nome}"? Esta ação não pode ser desfeita.`;
            if (!window.confirm(aviso)) return;
            void executar(async () => {
              await apagarProduto(produto.id);
              router.push("/produtos");
            });
          }}
          disabled={ocupado}
          className="inline-flex justify-center rounded-full border border-red-500/50 px-5 py-3 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:opacity-50"
        >
          Apagar
        </button>
      </div>
    </div>
  );
}
