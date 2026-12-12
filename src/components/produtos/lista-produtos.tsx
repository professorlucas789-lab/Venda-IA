"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { analisarProduto } from "@/lib/analise";
import { criarExportacao, nomeFicheiroExportacao } from "@/lib/armazenamento";
import { formatarKz, ROTULOS_ESTADO, ROTULOS_TIPO } from "@/lib/formatacao";
import { descarregarFicheiro, importarProdutos, useProdutos } from "@/lib/use-produtos";
import { EstadoArmazenamentoAviso } from "@/components/ui/estado-armazenamento";
import { MigracaoLocal } from "@/components/produtos/migracao-local";
import { SeloDecisao, SeloEstado, SeloScore, SeloTipo } from "@/components/ui/selos";
import { ESTADOS_PRODUTO, TIPOS_PRODUTO } from "@/types";

type Ordenacao = "score" | "recentes" | "nome";

const estiloFiltro =
  "w-full min-w-0 rounded-xl border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus:border-accent";

export function ListaProdutos() {
  const armazenamento = useProdutos();
  const [pesquisa, setPesquisa] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [filtroEstado, setFiltroEstado] = useState("");
  const [ordenacao, setOrdenacao] = useState<Ordenacao>("score");
  const [aImportar, setAImportar] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const ficheiroRef = useRef<HTMLInputElement>(null);

  const produtos = useMemo(
    () => (armazenamento.estado === "pronto" ? armazenamento.produtos : []),
    [armazenamento]
  );

  const linhas = useMemo(() => {
    const termo = pesquisa.trim().toLowerCase();
    return produtos
      .filter((p) => !filtroTipo || p.tipo === filtroTipo)
      .filter((p) => !filtroEstado || p.estado === filtroEstado)
      .filter((p) => !termo || p.nome.toLowerCase().includes(termo) || p.nicho.toLowerCase().includes(termo))
      .map((produto) => ({ produto, analise: analisarProduto(produto) }))
      .sort((a, b) => {
        if (ordenacao === "nome") return a.produto.nome.localeCompare(b.produto.nome, "pt");
        if (ordenacao === "recentes") return b.produto.criadoEm.localeCompare(a.produto.criadoEm);
        return b.analise.score - a.analise.score;
      });
  }, [produtos, pesquisa, filtroTipo, filtroEstado, ordenacao]);

  function exportar() {
    const ofertas = armazenamento.estado === "pronto" ? armazenamento.ofertas : [];
    descarregarFicheiro(nomeFicheiroExportacao(), JSON.stringify(criarExportacao(produtos, ofertas), null, 2));
    setMensagem({ tipo: "ok", texto: `${produtos.length} produto(s) e ${ofertas.length} oferta(s) exportado(s).` });
  }

  async function importar(evento: ChangeEvent<HTMLInputElement>) {
    const ficheiro = evento.target.files?.[0];
    evento.target.value = ""; // permite escolher o mesmo ficheiro outra vez
    if (!ficheiro) return;
    setAImportar(true);
    setMensagem(null);
    try {
      const resumo = await importarProdutos(await ficheiro.text());
      const partes = [`${resumo.novos} novo(s)`, `${resumo.atualizados} atualizado(s)`];
      if (resumo.ofertas) partes.push(`${resumo.ofertas} oferta(s) gravada(s)`);
      if (resumo.ignorados) partes.push(`${resumo.ignorados} ignorado(s) por serem mais antigos`);
      if (resumo.invalidos) partes.push(`${resumo.invalidos} inválido(s) rejeitado(s)`);
      setMensagem({ tipo: resumo.invalidos ? "erro" : "ok", texto: `Importação concluída: ${partes.join(", ")}.` });
    } catch (erro) {
      setMensagem({ tipo: "erro", texto: `Importação falhou: ${(erro as Error).message}` });
    } finally {
      setAImportar(false);
    }
  }

  if (armazenamento.estado !== "pronto") return <EstadoArmazenamentoAviso estado={armazenamento} />;

  return (
    <div className="grid gap-6">
      <EstadoArmazenamentoAviso estado={armazenamento} />
      <MigracaoLocal />

      <div className="flex flex-wrap gap-3">
        <Link
          href="/produtos/novo"
          className="inline-flex rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong"
        >
          + Registar produto
        </Link>
        <button
          type="button"
          onClick={exportar}
          disabled={produtos.length === 0}
          className="rounded-full border border-border px-4 py-3 text-sm font-semibold hover:bg-panel disabled:opacity-40"
        >
          Exportar JSON
        </button>
        <button
          type="button"
          onClick={() => ficheiroRef.current?.click()}
          disabled={aImportar}
          className="rounded-full border border-border px-4 py-3 text-sm font-semibold hover:bg-panel disabled:opacity-50"
        >
          {aImportar ? "A importar…" : "Importar JSON"}
        </button>
        <input
          ref={ficheiroRef}
          type="file"
          accept="application/json,.json"
          onChange={importar}
          className="hidden"
          data-testid="importar-ficheiro"
        />
      </div>

      {mensagem && (
        <p
          role="status"
          className={`rounded-2xl border p-4 text-sm ${
            mensagem.tipo === "ok"
              ? "border-accent/40 bg-accent/10 text-accent"
              : "border-amber-400/40 bg-amber-400/10 text-amber-200"
          }`}
        >
          {mensagem.texto}
        </p>
      )}

      {produtos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-border p-10 text-center">
          <p className="font-semibold">Ainda não há produtos.</p>
          <p className="mt-2 text-sm text-muted">Registe o primeiro produto ou importe um ficheiro exportado.</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <input
              type="search"
              placeholder="Pesquisar nome ou nicho"
              value={pesquisa}
              onChange={(e) => setPesquisa(e.target.value)}
              className={`${estiloFiltro} col-span-2 md:col-span-1`}
              aria-label="Pesquisar"
            />
            <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)} className={estiloFiltro} aria-label="Tipo">
              <option value="">Todos os tipos</option>
              {TIPOS_PRODUTO.map((t) => (
                <option key={t} value={t}>
                  {ROTULOS_TIPO[t]}
                </option>
              ))}
            </select>
            <select
              value={filtroEstado}
              onChange={(e) => setFiltroEstado(e.target.value)}
              className={estiloFiltro}
              aria-label="Estado"
            >
              <option value="">Todos os estados</option>
              {ESTADOS_PRODUTO.map((e) => (
                <option key={e} value={e}>
                  {ROTULOS_ESTADO[e]}
                </option>
              ))}
            </select>
            <select
              value={ordenacao}
              onChange={(e) => setOrdenacao(e.target.value as Ordenacao)}
              className={`${estiloFiltro} col-span-2 md:col-span-1`}
              aria-label="Ordenar"
            >
              <option value="score">Maior score</option>
              <option value="recentes">Mais recentes</option>
              <option value="nome">Nome (A–Z)</option>
            </select>
          </div>

          <p className="text-sm text-muted">
            {linhas.length} de {produtos.length} produto(s)
          </p>

          <ul className="grid gap-3">
            {linhas.map(({ produto, analise }) => (
              <li key={produto.id}>
                <Link
                  href={`/produtos/${produto.id}`}
                  className="flex items-start gap-4 rounded-2xl border border-border bg-panel p-4 hover:border-accent/50"
                >
                  <SeloScore score={analise.score} decisao={analise.decisao} />
                  <div className="min-w-0 flex-1">
                    <p className="break-words font-semibold">{produto.nome}</p>
                    <p className="mt-1 text-sm text-muted">
                      {produto.nicho} · margem {formatarKz(analise.margem)} · CPA máx. {formatarKz(analise.cpaMaximo)}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <SeloDecisao decisao={analise.decisao} />
                      <SeloTipo tipo={produto.tipo} />
                      <SeloEstado estado={produto.estado} />
                      {analise.alertas.length > 0 && (
                        <span className="rounded-full bg-amber-400/15 px-3 py-1 text-xs text-amber-200">
                          ⚠ {analise.alertas.length} alerta(s)
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
