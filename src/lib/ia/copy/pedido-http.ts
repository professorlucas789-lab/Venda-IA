// Leitura e validação dos corpos dos pedidos HTTP da geração (puro, sem rede).
// O user_id nunca vem do corpo: vem da sessão verificada (getClaims).

import { lerChaveIdempotencia } from "@/lib/ia/idempotencia";
import type { MotivoVersao } from "@/lib/ia/copy/escrita";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const COMENTARIO_MAX = 1000;

export type Lido<T> = { ok: true; valor: T } | { ok: false; mensagem: string };

function objeto(corpo: unknown): Record<string, unknown> | null {
  return corpo && typeof corpo === "object" && !Array.isArray(corpo) ? (corpo as Record<string, unknown>) : null;
}

function comentario(v: unknown): Lido<string | null> {
  if (v === undefined || v === null) return { ok: true, valor: null };
  if (typeof v !== "string") return { ok: false, mensagem: "O comentário tem de ser texto." };
  const t = v.trim();
  if ([...t].length > COMENTARIO_MAX) return { ok: false, mensagem: `O comentário tem no máximo ${COMENTARIO_MAX} caracteres.` };
  return { ok: true, valor: t || null };
}

export type PedidoGeracaoHttp = {
  ofertaId: string;
  chave: string;
  motivo: MotivoVersao;
  grupoId: string | null;
  comentario: string | null;
};

/** `POST /api/ia/copy`: `{ oferta_id, chave_idempotencia, motivo?, grupo_id?, comentario? }`. */
export function lerPedidoGeracao(corpo: unknown): Lido<PedidoGeracaoHttp> {
  const c = objeto(corpo);
  if (!c) return { ok: false, mensagem: "Pedido inválido." };
  const chave = lerChaveIdempotencia(c);
  if (!chave) return { ok: false, mensagem: "Pedido inválido: falta a identificação do clique." };
  if (typeof c.oferta_id !== "string" || !c.oferta_id.trim() || c.oferta_id.length > 100) {
    return { ok: false, mensagem: "Pedido inválido: falta a oferta." };
  }
  const motivo = c.motivo ?? "inicial";
  if (motivo !== "inicial" && motivo !== "correcao" && motivo !== "nova_tentativa") {
    return { ok: false, mensagem: "Pedido inválido: motivo desconhecido." };
  }
  let grupoId: string | null = null;
  if (motivo !== "inicial") {
    if (typeof c.grupo_id !== "string" || !UUID.test(c.grupo_id)) return { ok: false, mensagem: "Pedido inválido: falta a versão a refazer." };
    grupoId = c.grupo_id.toLowerCase();
  } else if (c.grupo_id !== undefined && c.grupo_id !== null) {
    return { ok: false, mensagem: "Pedido inválido: a primeira geração não tem versão anterior." };
  }
  const com = comentario(c.comentario);
  if (!com.ok) return com;
  if (motivo !== "correcao" && com.valor) return { ok: false, mensagem: "Pedido inválido: o comentário só se usa ao corrigir." };
  return { ok: true, valor: { ofertaId: c.oferta_id.trim(), chave, motivo, grupoId, comentario: com.valor } };
}

export type DecisaoHttp = {
  decisao: "aprovar" | "corrigir" | "rejeitar";
  comentario: string | null;
  lembrar: boolean;
  chave: string;
};

/** `POST /api/entregaveis/[id]/decisao`: `{ decisao, comentario?, lembrar?, chave_idempotencia }`. */
export function lerDecisao(corpo: unknown): Lido<DecisaoHttp> {
  const c = objeto(corpo);
  if (!c) return { ok: false, mensagem: "Pedido inválido." };
  const chave = lerChaveIdempotencia(c);
  if (!chave) return { ok: false, mensagem: "Pedido inválido: falta a identificação do clique." };
  if (c.decisao !== "aprovar" && c.decisao !== "corrigir" && c.decisao !== "rejeitar") {
    return { ok: false, mensagem: "Pedido inválido: decisão desconhecida." };
  }
  const com = comentario(c.comentario);
  if (!com.ok) return com;
  if (c.decisao !== "aprovar" && !com.valor) {
    return {
      ok: false,
      mensagem: c.decisao === "corrigir" ? "Escreva o que quer mudar." : "Escreva o motivo da rejeição."
    };
  }
  if (c.lembrar !== undefined && typeof c.lembrar !== "boolean") return { ok: false, mensagem: "Pedido inválido: lembrar tem de ser sim ou não." };
  const lembrar = c.lembrar === true;
  if (lembrar && c.decisao === "aprovar") return { ok: false, mensagem: "\"Lembrar\" só se usa ao corrigir ou rejeitar." };
  return { ok: true, valor: { decisao: c.decisao, comentario: com.valor, lembrar, chave } };
}

export function idValido(id: unknown): id is string {
  return typeof id === "string" && UUID.test(id);
}
