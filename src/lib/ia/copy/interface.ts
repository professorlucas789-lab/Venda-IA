// Lógica pura da interface dos textos com IA (plano 1B4): que botões aparecem em cada estado,
// o rótulo do botão principal e as mensagens. Sem rede e sem React: testável com vitest.
// Os limites e as transições espelham o trigger da E-b e `decidir_entregavel` (a base decide
// sempre; a interface só evita mostrar botões que a base recusaria).

import { formatarUsd } from "@/lib/ia/custos";
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";
import type { EstadoEntregavel, MotivoVersao } from "@/lib/ia/copy/escrita";

export const LIMITE_CORRECOES = 3;
export const LIMITE_TENTATIVAS = 2;
export const MENSAGEM_LIMITE_CORRECOES = "Já usou as 3 correções. Aprove ou rejeite esta versão.";
export const MENSAGEM_LIMITE_TENTATIVAS = "Já usou as 2 novas tentativas desta geração.";

/** Versão tal como chega do GET /api/entregaveis (JSON de `VersaoComCustos`). */
export type VersaoUI = {
  id: string;
  grupoId: string;
  versao: number;
  motivoVersao: MotivoVersao;
  estado: EstadoEntregavel;
  conteudo: ConteudoCopy | null;
  parecer: ParecerRevisor | null;
  comentario: string | null;
  motivoFalha: string | null;
  criadoEm: string;
  custos: { autorizadoUsd: number; efetivoUsd: number };
};

export type PrevisaoUI = {
  bloqueio: string | null;
  avisos: string[];
  estimadoUsd: number;
  maximoUsd: number;
  cabe: boolean;
  motivo: string | null;
};

export type DisponibilidadeUI = { disponivel: true; modo: "real" | "simulado" } | { disponivel: false; motivo: string; acao: string };

export const ROTULO_ESTADO: Record<EstadoEntregavel, string> = {
  rascunho: "A escrever os textos…",
  em_revisao: "O Revisor está a verificar…",
  aguarda_aprovacao: "À espera da sua decisão",
  aprovado: "Aprovado",
  corrigir: "Precisa de correção",
  rejeitado: "Rejeitado",
  falhou: "A geração falhou"
};

const EM_CURSO: ReadonlySet<EstadoEntregavel> = new Set(["rascunho", "em_revisao"]);
const FINAIS: ReadonlySet<EstadoEntregavel> = new Set(["aprovado", "rejeitado"]);

export function emCurso(estado: EstadoEntregavel): boolean {
  return EM_CURSO.has(estado);
}

export function estadoFinal(estado: EstadoEntregavel): boolean {
  return FINAIS.has(estado);
}

export type GrupoAtual = {
  viva: VersaoUI;
  nCorrecoes: number;
  nTentativas: number;
  /** Versões anteriores do mesmo grupo (da mais recente para a mais antiga). */
  anteriores: VersaoUI[];
  /** Soma do custo efetivo de todas as versões do grupo. */
  custoGrupoUsd: number;
};

/**
 * Grupo da versão mais recente da oferta. As versões vêm do servidor da mais recente para a
 * mais antiga; a "viva" é a de maior número no grupo.
 */
export function grupoAtual(versoes: readonly VersaoUI[]): GrupoAtual | null {
  if (versoes.length === 0) return null;
  const grupoId = versoes[0].grupoId;
  const doGrupo = versoes.filter((v) => v.grupoId === grupoId).sort((a, b) => b.versao - a.versao);
  const [viva, ...anteriores] = doGrupo;
  return {
    viva,
    nCorrecoes: doGrupo.filter((v) => v.motivoVersao === "correcao").length,
    nTentativas: doGrupo.filter((v) => v.motivoVersao === "nova_tentativa").length,
    anteriores,
    custoGrupoUsd: doGrupo.reduce((s, v) => s + (Number.isFinite(v.custos.efetivoUsd) ? v.custos.efetivoUsd : 0), 0)
  };
}

export type AcoesVersao = {
  aprovar: boolean;
  /** Pedir uma correção com comentário (a nova versão é gerada no mesmo clique). */
  corrigir: boolean;
  rejeitar: boolean;
  /** O Revisor reprovou: gerar a correção a partir dos motivos dele. */
  gerarCorrecao: boolean;
  novaTentativa: boolean;
  interromper: boolean;
  /** Mensagem de limite (correções ou tentativas esgotadas). */
  aviso: string | null;
};

const NENHUMA: AcoesVersao = {
  aprovar: false,
  corrigir: false,
  rejeitar: false,
  gerarCorrecao: false,
  novaTentativa: false,
  interromper: false,
  aviso: null
};

/** T5: botões por estado. Aprovar só em `aguarda_aprovacao`; estados finais sem botões. */
export function acoesDaVersao(g: Pick<GrupoAtual, "viva" | "nCorrecoes" | "nTentativas">): AcoesVersao {
  const correcoesEsgotadas = g.nCorrecoes >= LIMITE_CORRECOES;
  switch (g.viva.estado) {
    case "rascunho":
    case "em_revisao":
      return { ...NENHUMA, interromper: true };
    case "aguarda_aprovacao":
      return {
        ...NENHUMA,
        aprovar: g.viva.parecer?.resultado === "aprovado",
        corrigir: !correcoesEsgotadas,
        rejeitar: true,
        aviso: correcoesEsgotadas ? MENSAGEM_LIMITE_CORRECOES : null
      };
    case "corrigir":
      return {
        ...NENHUMA,
        gerarCorrecao: !correcoesEsgotadas,
        rejeitar: true,
        aviso: correcoesEsgotadas ? MENSAGEM_LIMITE_CORRECOES : null
      };
    case "falhou": {
      const esgotadas = g.nTentativas >= LIMITE_TENTATIVAS;
      return { ...NENHUMA, novaTentativa: !esgotadas, aviso: esgotadas ? MENSAGEM_LIMITE_TENTATIVAS : null };
    }
    default:
      return NENHUMA;
  }
}

export type BotaoGerar = {
  /** Mostrar o botão principal "Gerar textos" (sem versão, versão final ou tentativas esgotadas). */
  visivel: boolean;
  ativo: boolean;
  rotulo: string;
  /** Porque está desativado (com o que fazer). */
  motivo: string | null;
};

export function rotuloComCusto(base: string, previsao: PrevisaoUI | null): string {
  return previsao && previsao.estimadoUsd > 0 ? `${base} (≈ ${formatarUsd(previsao.estimadoUsd)})` : base;
}

/** Botão principal (T13): um só passo, com o custo estimado no rótulo. */
export function botaoGerar(p: {
  previsao: PrevisaoUI | null;
  ia: DisponibilidadeUI | null;
  grupo: GrupoAtual | null;
}): BotaoGerar {
  const g = p.grupo;
  const visivel = !g || estadoFinal(g.viva.estado) || (g.viva.estado === "falhou" && g.nTentativas >= LIMITE_TENTATIVAS);
  const rotulo = rotuloComCusto(g ? "Gerar textos novos" : "Gerar textos", p.previsao);
  let motivo: string | null = null;
  if (!p.previsao) motivo = "Não foi possível preparar a geração. Recarregue a página.";
  else if (p.previsao.bloqueio) motivo = p.previsao.bloqueio;
  else if (!p.previsao.cabe) motivo = p.previsao.motivo ?? "A geração passaria o limite por execução.";
  else if (p.ia && !p.ia.disponivel) motivo = `${p.ia.motivo} ${p.ia.acao}`;
  else if (!p.ia) motivo = "Não foi possível confirmar a configuração da IA. Recarregue a página.";
  else if (g && emCurso(g.viva.estado)) motivo = "Já há textos a ser gerados para esta oferta.";
  return { visivel, ativo: visivel && motivo === null, rotulo, motivo };
}

export type ErroUI = { codigo: string; mensagem: string; acao?: string };

/** Erro para o utilizador a partir da resposta HTTP (nunca em silêncio, 1B4.5). */
export function erroDaResposta(status: number, corpo: unknown): ErroUI {
  const erro = (corpo as { erro?: Partial<ErroUI> } | null)?.erro;
  if (erro && typeof erro.mensagem === "string" && erro.mensagem) {
    return { codigo: typeof erro.codigo === "string" ? erro.codigo : "erro", mensagem: erro.mensagem, acao: typeof erro.acao === "string" ? erro.acao : undefined };
  }
  if (status === 401) return { codigo: "sem_sessao", mensagem: "Sessão terminada.", acao: "Entre de novo." };
  if (status >= 500) return { codigo: "servidor", mensagem: "O servidor não conseguiu responder.", acao: "Tente de novo daqui a pouco." };
  return { codigo: "resposta_invalida", mensagem: "O servidor respondeu de forma inesperada.", acao: "Recarregue a página e tente de novo." };
}

export const ERRO_SEM_REDE: ErroUI = { codigo: "sem_rede", mensagem: "Sem ligação ao VendaFlow.", acao: "Verifique a internet e tente de novo." };

/** Texto das objeções para copiar de uma vez. */
export function textoObjecoes(c: ConteudoCopy): string {
  return c.objecoes.map((o) => `${o.objecao}\n${o.resposta}`).join("\n\n");
}

/** Motivos do parecer em linguagem simples (regras primeiro, depois a IA). */
export function motivosDoParecer(p: ParecerRevisor | null): string[] {
  if (!p) return [];
  const m: string[] = [];
  for (const t of p.regras.termosRisco) m.push(`"${t.encontrado}" (${t.campo}): ${t.motivo}`);
  for (const w of p.regras.palavrasProibidasMarca) m.push(`Palavra proibida pela marca: "${w.palavra}" (${w.campo})`);
  for (const pr of p.regras.precosDivergentes) m.push(`Preço "${pr.encontrado}" (${pr.campo}) diferente da oferta (${pr.esperado})`);
  for (const i of p.ia?.motivos ?? []) m.push(`${i.motivo}${i.trecho ? ` ("${i.trecho}")` : ""}${i.sugestao ? `. Sugestão: ${i.sugestao}` : ""}`);
  return m;
}
