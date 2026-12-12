"use client";

import Link from "next/link";
import { analisarProduto } from "@/lib/analise";
import { formatarData, formatarKz, ROTULOS_ESTADO } from "@/lib/formatacao";
import { useProdutos } from "@/lib/use-produtos";
import { EstadoArmazenamentoAviso } from "@/components/ui/estado-armazenamento";
import { MigracaoLocal } from "@/components/produtos/migracao-local";
import { SeloDecisao, SeloScore } from "@/components/ui/selos";
import { ESTADOS_PRODUTO } from "@/types";

/**
 * O aviso de migração fica fora do conteúdo: assim não é recriado (nem perde a mensagem de sucesso)
 * quando a lista passa de vazia a preenchida depois do envio.
 */
export function Painel() {
  return (
    <>
      <MigracaoLocal />
      <ConteudoPainel />
    </>
  );
}

function ConteudoPainel() {
  const armazenamento = useProdutos();
  if (armazenamento.estado !== "pronto") return <EstadoArmazenamentoAviso estado={armazenamento} />;

  const { produtos } = armazenamento;

  if (produtos.length === 0) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-10 text-center">
        <p className="text-lg font-semibold">Comece pelo primeiro produto.</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-muted">
          Registe preço, custos e avaliação. O VendaFlow calcula a margem, o CPA máximo e diz se vale a pena testar.
        </p>
        <Link
          href="/produtos/novo"
          className="mt-6 inline-flex rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong"
        >
          + Registar produto
        </Link>
      </div>
    );
  }

  const analisados = produtos.map((produto) => ({ produto, analise: analisarProduto(produto) }));
  const melhores = analisados
    .filter(({ produto }) => produto.estado !== "descartado")
    .sort((a, b) => b.analise.score - a.analise.score)
    .slice(0, 5);
  const recentes = [...analisados].sort((a, b) => b.produto.criadoEm.localeCompare(a.produto.criadoEm)).slice(0, 5);

  return (
    <div className="grid gap-8">
      <EstadoArmazenamentoAviso estado={armazenamento} />

      <section aria-label="Produtos por estado" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {ESTADOS_PRODUTO.map((estado) => (
          <div key={estado} className="rounded-2xl border border-border bg-panel p-4">
            <p className="text-xs text-muted">{ROTULOS_ESTADO[estado]}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums">
              {produtos.filter((p) => p.estado === estado).length}
            </p>
          </div>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-3xl border border-border bg-panel p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Top 5 por score</h2>
          <p className="text-xs text-muted">Exclui produtos descartados</p>
          <ul className="mt-4 grid gap-3">
            {melhores.map(({ produto, analise }) => (
              <li key={produto.id}>
                <Link href={`/produtos/${produto.id}`} className="flex items-center gap-3 rounded-xl p-2 hover:bg-panel-strong">
                  <SeloScore score={analise.score} decisao={analise.decisao} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{produto.nome}</p>
                    <p className="text-xs text-muted">CPA máx. {formatarKz(analise.cpaMaximo)}</p>
                  </div>
                  <SeloDecisao decisao={analise.decisao} />
                </Link>
              </li>
            ))}
            {melhores.length === 0 && <li className="text-sm text-muted">Todos os produtos estão descartados.</li>}
          </ul>
        </section>

        <section className="rounded-3xl border border-border bg-panel p-5 sm:p-6">
          <h2 className="text-lg font-semibold">Registados recentemente</h2>
          <ul className="mt-4 grid gap-3">
            {recentes.map(({ produto }) => (
              <li key={produto.id}>
                <Link href={`/produtos/${produto.id}`} className="flex items-center justify-between gap-3 rounded-xl p-2 hover:bg-panel-strong">
                  <span className="min-w-0 truncate font-medium">{produto.nome}</span>
                  <span className="shrink-0 text-xs text-muted">{formatarData(produto.criadoEm)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
