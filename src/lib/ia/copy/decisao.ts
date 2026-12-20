// Decisões do utilizador sobre uma versão (contrato MVP-1A, 7.7; plano 1B3).
//
// `decidir_entregavel` corre com a SESSÃO do utilizador (`auth.uid()` na base). Ao decidir
// "corrigir", a nova versão (`correcao`) é gerada no mesmo pedido: um só clique.
// O "lembrar" é tratado pela base: sem ele, nenhuma preferência é criada (T11).

import { ErroEscrita, codigoDaMensagem, type EstadoEntregavel } from "@/lib/ia/copy/escrita";
import type { ClienteRpc } from "@/lib/ia/financeiro";
import { chaveDerivada } from "@/lib/ia/copy/chaves";
import { ERROS_GERACAO, type ErroGeracao, type PedidoGeracao, type ResultadoGeracao, type VersaoLida } from "@/lib/ia/copy/geracao";
import type { DecisaoHttp } from "@/lib/ia/copy/pedido-http";

export type ResultadoDecisao =
  | {
      ok: true;
      decisao: DecisaoHttp["decisao"];
      estadoNovo: EstadoEntregavel;
      preferenciaId: string | null;
      repetida: boolean;
      /** Só ao corrigir: resultado da geração da nova versão. */
      correcao: ResultadoGeracao | null;
    }
  | { ok: false; status: number; erro: ErroGeracao };

const ERRO_BASE: ErroGeracao = ERROS_GERACAO.base;

function erroDecisao(e: ErroEscrita): { status: number; erro: ErroGeracao } {
  switch (e.codigo) {
    case "entregavel_nao_encontrado":
      return { status: 404, erro: { codigo: e.codigo, mensagem: "Esta versão já não existe.", acao: "Recarregue a página.", tentarDeNovo: false } };
    case "versao_nao_viva":
      return { status: 409, erro: { codigo: e.codigo, mensagem: "Já existe uma versão mais recente.", acao: "Recarregue a página.", tentarDeNovo: false } };
    case "limite_correcoes":
      return { status: 409, erro: ERROS_GERACAO.limiteCorrecoes };
    case "revisor_reprovou":
      return {
        status: 409,
        erro: { codigo: e.codigo, mensagem: "O Revisor não aprovou esta versão: não pode ser aprovada.", acao: "Corrija ou rejeite.", tentarDeNovo: false }
      };
    case "transicao_invalida":
      return { status: 409, erro: ERROS_GERACAO.transicao };
    case "comentario_obrigatorio":
    case "comentario_longo":
    case "lembrar_invalido":
    case "decisao_invalida":
      return { status: 400, erro: { codigo: e.codigo, mensagem: "Pedido inválido.", acao: "Reveja o comentário e tente de novo.", tentarDeNovo: false } };
    case "chave_idempotencia_reutilizada":
      return { status: 400, erro: ERROS_GERACAO.chave };
    case "sem_sessao":
      return { status: 401, erro: { codigo: "sem_sessao", mensagem: "Sessão terminada. Entre de novo.", acao: "Entre de novo.", tentarDeNovo: false } };
    default:
      return { status: 500, erro: ERRO_BASE };
  }
}

export type DependenciasDecisao = {
  /** Cliente da SESSÃO (chave publicável + cookies): `decidir_entregavel` usa `auth.uid()`. */
  sessao: ClienteRpc;
  versaoPorId(id: string): Promise<VersaoLida | null>;
  gerar(pedido: PedidoGeracao): Promise<ResultadoGeracao>;
};

export async function executarDecisao(
  p: { userId: string; entregavelId: string; decisao: DecisaoHttp },
  deps: DependenciasDecisao
): Promise<ResultadoDecisao> {
  const d = p.decisao;
  let resposta: Awaited<ReturnType<ClienteRpc["rpc"]>>;
  try {
    resposta = await deps.sessao.rpc("decidir_entregavel", {
      p_id: p.entregavelId,
      p_decisao: d.decisao,
      p_comentario: d.comentario,
      p_chave_idempotencia: d.chave,
      p_lembrar: d.lembrar
    });
  } catch {
    return { ok: false, status: 500, erro: ERRO_BASE };
  }
  if (resposta.error) {
    const e = new ErroEscrita("decidir_entregavel", codigoDaMensagem(resposta.error.message), resposta.error.message, resposta.error.code);
    return { ok: false, ...erroDecisao(e) };
  }
  const r = (resposta.data ?? {}) as Record<string, unknown>;
  const estadoNovo = (typeof r.estado_novo === "string" ? r.estado_novo : "") as EstadoEntregavel;
  const base = {
    ok: true as const,
    decisao: d.decisao,
    estadoNovo,
    preferenciaId: typeof r.preferencia_id === "string" ? r.preferencia_id : null,
    repetida: r.repetida === true
  };
  if (d.decisao !== "corrigir") return { ...base, correcao: null };

  // Corrigir: gerar já a nova versão (a mesma decisão repetida usa a mesma chave → sem duplicados).
  const versao = await deps.versaoPorId(p.entregavelId);
  if (!versao) return { ok: false, status: 404, erro: ERROS_GERACAO.grupo };
  const correcao = await deps.gerar({
    userId: p.userId,
    ofertaId: versao.ofertaId,
    chave: chaveDerivada(d.chave, "correcao"),
    motivo: "correcao",
    grupoId: versao.grupoId,
    comentario: d.comentario
  });
  return { ...base, correcao };
}
