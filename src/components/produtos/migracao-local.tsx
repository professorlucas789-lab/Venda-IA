"use client";

import { useEffect, useState } from "react";
import { criarExportacao, nomeFicheiroExportacao } from "@/lib/armazenamento";
import {
  apagarProdutosLocais,
  descarregarFicheiro,
  lerProdutosLocais,
  migrarProdutosLocais,
  type DadosLocais,
  type ResumoImportacao
} from "@/lib/use-produtos";

type Fase = "pendente" | "a_enviar" | "enviado" | "erro";

/**
 * Faixa que aparece quando há produtos guardados só neste navegador (versão do Bloco 3).
 * Envia-os para a nuvem sem duplicar; a cópia local só é apagada depois de o utilizador confirmar.
 */
export function MigracaoLocal() {
  const [locais, setLocais] = useState<DadosLocais>(null);
  const [fase, setFase] = useState<Fase>("pendente");
  const [resumo, setResumo] = useState<ResumoImportacao | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  // localStorage só existe no navegador: lê-se depois de montar, para não haver diferenças com o servidor.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- leitura única de uma fonte externa ao React
    setLocais(lerProdutosLocais());
  }, []);

  if (!locais) return null;

  async function enviar() {
    setFase("a_enviar");
    setErro(null);
    try {
      setResumo(await migrarProdutosLocais());
      setFase("enviado");
    } catch (e) {
      setErro((e as Error).message);
      setFase("erro");
    }
  }

  function apagarCopiaLocal() {
    if (!window.confirm("Apagar a cópia dos produtos guardada neste navegador? Os produtos ficam na nuvem.")) return;
    apagarProdutosLocais();
    setLocais(null);
  }

  return (
    <section className="mb-6 grid gap-3 rounded-2xl border border-sky-400/40 bg-sky-400/10 p-4 text-sm">
      {fase === "enviado" && resumo ? (
        <>
          <p className="font-semibold text-sky-200">Produtos enviados para a nuvem.</p>
          <p className="text-muted">
            {resumo.novos} novo(s), {resumo.atualizados} atualizado(s), {resumo.ignorados} já estavam na nuvem
            {resumo.invalidos ? `, ${resumo.invalidos} inválido(s) não enviados` : ""}. Confirme na lista que está tudo
            certo antes de apagar a cópia local.
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={apagarCopiaLocal}
              className="rounded-full border border-border px-4 py-2 font-semibold hover:bg-panel"
            >
              Apagar cópia deste navegador
            </button>
          </div>
        </>
      ) : (
        <>
          <p className="font-semibold text-sky-200">
            Há {locais.produtos.length} produto(s) guardado(s) só neste navegador.
          </p>
          <p className="text-muted">Envie-os para a nuvem para os ver em qualquer dispositivo. Pode repetir sem criar duplicados.</p>
          {erro && <p className="text-red-300">{erro}</p>}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={enviar}
              disabled={fase === "a_enviar"}
              className="rounded-full bg-sky-400 px-4 py-2 font-semibold text-background hover:bg-sky-300 disabled:opacity-50"
            >
              {fase === "a_enviar" ? "A enviar…" : fase === "erro" ? "Tentar outra vez" : "Enviar para a nuvem"}
            </button>
            <button
              type="button"
              onClick={() =>
                descarregarFicheiro(
                  `local-${nomeFicheiroExportacao()}`,
                  JSON.stringify(criarExportacao(locais.produtos), null, 2)
                )
              }
              className="rounded-full border border-border px-4 py-2 font-semibold hover:bg-panel"
            >
              Descarregar cópia (JSON)
            </button>
          </div>
        </>
      )}
    </section>
  );
}
