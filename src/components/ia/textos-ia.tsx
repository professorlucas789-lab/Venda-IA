"use client";

// Contentor dos textos com IA de uma oferta: pedidos HTTP às rotas da 1B3 e estado da página.
// Uma chave nova por clique (contrato de integridade, 3.9): um duplo clique ou uma repetição do
// mesmo pedido nunca cria uma segunda geração nem um segundo gasto.

import { useCallback, useEffect, useRef, useState } from "react";
import { novaChaveIdempotencia } from "@/lib/ia/idempotencia";
import { emCurso, ERRO_SEM_REDE, erroDaResposta, type DisponibilidadeUI, type ErroUI, type PrevisaoUI, type VersaoUI } from "@/lib/ia/copy/interface";
import { clienteSupabase } from "@/lib/supabase/cliente";
import { PainelTextosIA, type AcoesPainel, type Ocupado } from "@/components/ia/painel-textos-ia";

type Lista = { ok: true; versoes: VersaoUI[]; previsao: PrevisaoUI | null; ia: DisponibilidadeUI };

/** Intervalo de atualização enquanto há uma geração em curso (para mostrar o estado e o Interromper). */
const ATUALIZAR_MS = 4000;

function irParaLogin() {
  window.location.replace(`/login?seguinte=${encodeURIComponent(window.location.pathname)}`);
}

async function pedir(url: string, init?: RequestInit): Promise<{ ok: true; corpo: unknown } | { ok: false; erro: ErroUI }> {
  let r: Response;
  try {
    r = await fetch(url, { ...init, headers: { "content-type": "application/json", ...init?.headers }, cache: "no-store" });
  } catch {
    return { ok: false, erro: ERRO_SEM_REDE };
  }
  const corpo = (await r.json().catch(() => null)) as unknown;
  if (r.status === 401) irParaLogin();
  if (!r.ok || !(corpo as { ok?: unknown } | null)?.ok) return { ok: false, erro: erroDaResposta(r.status, corpo) };
  return { ok: true, corpo };
}

/**
 * Data da última gravação da oferta, lida da base (RLS) e não da memória da página, que pode ser
 * anterior a uma alteração feita noutro separador. null se não se conseguir ler: o painel avisa.
 */
export async function lerGravacaoDaOferta(ofertaId: string): Promise<string | null> {
  try {
    const { data, error } = await clienteSupabase()
      .from("ofertas")
      .select("atualizado_em")
      .eq("id", ofertaId)
      .maybeSingle<{ atualizado_em: string }>();
    return error ? null : (data?.atualizado_em ?? null);
  } catch {
    return null;
  }
}

export function TextosIA({ ofertaId }: { ofertaId: string }) {
  const [estado, setEstado] = useState<"a_carregar" | "erro" | "pronto">("a_carregar");
  const [lista, setLista] = useState<Lista | null>(null);
  const [ofertaAtualizadaEm, setOfertaAtualizadaEm] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<Ocupado>(null);
  const [erro, setErro] = useState<ErroUI | null>(null);
  const ativo = useRef(true);

  const aplicar = useCallback(([r, gravacao]: [Awaited<ReturnType<typeof pedir>>, string | null]) => {
    if (!ativo.current) return;
    if (r.ok) {
      setOfertaAtualizadaEm(gravacao);
      setLista(r.corpo as Lista);
      setEstado("pronto");
    } else {
      // Um erro numa atualização não apaga o que já está no ecrã.
      setErro(r.erro);
      setEstado((e) => (e === "pronto" ? e : "erro"));
    }
  }, []);

  const urlLista = `/api/entregaveis?ofertaId=${encodeURIComponent(ofertaId)}`;
  const carregar = useCallback(
    () => Promise.all([pedir(urlLista), lerGravacaoDaOferta(ofertaId)]).then(aplicar),
    [urlLista, ofertaId, aplicar]
  );

  useEffect(() => {
    ativo.current = true;
    void carregar();
    return () => {
      ativo.current = false;
    };
  }, [carregar]);

  // Enquanto há uma geração em curso (nesta página ou noutra), atualiza o estado periodicamente.
  const viva = lista?.versoes[0];
  const aDecorrer = ocupado === "gerar" || ocupado === "decidir" || (viva !== undefined && emCurso(viva.estado));
  useEffect(() => {
    if (!aDecorrer) return;
    const t = window.setInterval(() => void carregar(), ATUALIZAR_MS);
    return () => window.clearInterval(t);
  }, [aDecorrer, carregar]);

  const executar = useCallback(
    async (tipo: Exclude<Ocupado, null>, url: string, corpo: unknown) => {
      setOcupado(tipo);
      setErro(null);
      const r = await pedir(url, { method: "POST", body: JSON.stringify(corpo) });
      if (!ativo.current) return;
      if (!r.ok) setErro(r.erro);
      else {
        // Uma correção pedida pode falhar depois de a decisão ser gravada: mostrar o motivo.
        const correcao = (r.corpo as { correcao?: { ok?: boolean; erro?: ErroUI } | null }).correcao;
        if (correcao && correcao.ok === false && correcao.erro) setErro(correcao.erro);
      }
      await carregar();
      setOcupado(null);
    },
    [carregar]
  );

  const acoes: AcoesPainel = {
    gerar: (motivo, grupoId) =>
      void executar("gerar", "/api/ia/copy", {
        oferta_id: ofertaId,
        chave_idempotencia: novaChaveIdempotencia(),
        motivo,
        ...(grupoId ? { grupo_id: grupoId } : {})
      }),
    decidir: (id, decisao, comentario, lembrar) =>
      void executar("decidir", `/api/entregaveis/${encodeURIComponent(id)}/decisao`, {
        decisao,
        chave_idempotencia: novaChaveIdempotencia(),
        ...(comentario ? { comentario } : {}),
        ...(lembrar ? { lembrar: true } : {})
      }),
    interromper: (id) => void executar("interromper", `/api/entregaveis/${encodeURIComponent(id)}/interromper`, {}),
    recarregar: () => {
      setErro(null);
      setEstado("a_carregar");
      void carregar();
    }
  };

  return (
    <PainelTextosIA
      estado={estado}
      versoes={lista?.versoes ?? []}
      ofertaAtualizadaEm={ofertaAtualizadaEm}
      previsao={lista?.previsao ?? null}
      ia={lista?.ia ?? null}
      ocupado={ocupado}
      erro={erro}
      acoes={acoes}
    />
  );
}
