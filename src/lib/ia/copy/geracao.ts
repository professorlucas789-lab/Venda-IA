import "server-only";
// Geração de textos com IA (contrato MVP-1A, secção 7; plano 1B3).
//
// Ordem: contexto → dados (sessão, RLS) → verificação financeira → reserva planeada → versão
// (`criar_versao`) → reservar Copywriter E Revisor → ligar → Copywriter → validar → concluir →
// `gravar_conteudo` → Revisor (regras; IA só se as regras passarem) → concluir → `gravar_parecer`.
//
// Garantias:
// - nada é escrito nem gasto antes da verificação financeira e da reserva planeada (≤ $0,50);
// - a IA só é chamada depois de a base aceitar as DUAS reservas;
// - qualquer falha fecha as execuções abertas (`falhar`) e marca a versão como `falhou`;
// - nunca escreve diretamente em tabelas: só funções da base (financeiras e de escrita).

import { custoDaResposta, MODELO_PADRAO, type UsoDaResposta } from "@/lib/ia/custos";
import { classificarErroIA, consumoDoErro, detalheTecnico, erroIA, type ErroIA } from "@/lib/ia/erros";
import {
  comUmaRepeticao,
  concluirExecucao,
  falharExecucao,
  iniciarExecucao,
  reservarExecucao,
  type ClienteRpc,
  type Reserva
} from "@/lib/ia/financeiro";
import { VALIDADE_RESERVA_MS } from "@/lib/ia/limites";
import { chaveDerivada } from "@/lib/ia/copy/chaves";
import { CONTEXTO_PADRAO, validarContexto, type ContextoMercado } from "@/lib/ia/copy/contexto";
import {
  criarVersao,
  ErroEscrita,
  gravarConteudo,
  gravarParecer,
  ligarExecucao,
  marcarFalha,
  type EstadoEntregavel,
  type MotivoVersao
} from "@/lib/ia/copy/escrita";
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";
import { MENSAGEM_LIMITE_CORRECOES, MENSAGEM_LIMITE_TENTATIVAS } from "@/lib/ia/copy/interface";
import { instrucoesCopywriter, instrucoesRevisor, type MarcaInstrucoes } from "@/lib/ia/copy/instrucoes";
import { pedidoCopywriter, pedidoRevisor, type PedidoIA } from "@/lib/ia/copy/pedidos";
import { planearReserva, tokensDoPedido, tokensRevisorPiorCaso } from "@/lib/ia/copy/reserva";
import { aplicarRegras, totalFalhas } from "@/lib/ia/copy/revisor-regras";
import { interpretarRespostaCopy, interpretarRespostaRevisor, montarParecer } from "@/lib/ia/copy/validacao";
import { verificarOferta } from "@/lib/ia/copy/verificacao";
import type { Oferta, Produto } from "@/types";

export const AGENTE_COPYWRITER = "copywriter";
export const AGENTE_REVISOR = "revisor";
export const TIPO_GERACAO = "textos";
export const MOTIVO_INTERROMPIDO = "interrompido pelo utilizador";

/** Forma mínima da resposta da API usada aqui. */
export type RespostaIA = {
  model: string;
  usage: UsoDaResposta;
  content: ReadonlyArray<{ type: string; text?: string }>;
  stop_reason: string | null;
  _request_id?: string | null;
};

export type MarcaGeracao = MarcaInstrucoes & { id: string };

export type DadosGeracao = {
  produto: Produto;
  oferta: Oferta;
  marca: MarcaGeracao | null;
  preferencias: ReadonlyArray<{ id: string; texto: string }>;
};

/** Versão lida com a sessão do utilizador (RLS). */
export type VersaoLida = {
  id: string;
  grupoId: string;
  ofertaId: string;
  versao: number;
  estado: EstadoEntregavel;
  conteudo: ConteudoCopy | null;
  parecer: ParecerRevisor | null;
  comentario: string | null;
  motivoFalha: string | null;
  atualizadoEm: string;
};

export type DependenciasGeracao = {
  /** Cliente com a chave secreta (funções da base). null = registo indisponível. */
  financeiro: ClienteRpc | null;
  modo: "real" | "simulado";
  chaveConfigurada: boolean;
  carregar(ofertaId: string): Promise<DadosGeracao | null>;
  versaoPorId(id: string): Promise<VersaoLida | null>;
  /** Versão mais recente do grupo. */
  versaoViva(grupoId: string): Promise<VersaoLida | null>;
  /** Versão da oferta em `rascunho` ou `em_revisao`, se houver. */
  versaoEmCurso(ofertaId: string): Promise<VersaoLida | null>;
  chamarIA(pedido: PedidoIA): Promise<RespostaIA>;
  agora(): Date;
  registar?(mensagem: string): void;
};

export type PedidoGeracao = {
  userId: string;
  ofertaId: string;
  chave: string;
  motivo: MotivoVersao;
  grupoId: string | null;
  /** Pedido de correção do utilizador (só em `correcao`). */
  comentario?: string | null;
  contexto?: ContextoMercado;
};

export type ErroGeracao = { codigo: string; mensagem: string; acao: string; tentarDeNovo: boolean };

export type ResultadoGeracao =
  | {
      ok: true;
      entregavel: { id: string; grupoId: string; versao: number; estado: EstadoEntregavel };
      parecer: ParecerRevisor | null;
      custoUsd: number;
      repetida: boolean;
      avisos: string[];
    }
  | { ok: false; status: number; erro: ErroGeracao; entregavelId: string | null };

const ESTADO_HTTP_IA: Record<string, number> = {
  sem_chave: 503,
  registo_indisponivel: 503,
  limite_do_vendaflow: 429,
  demasiados_pedidos: 429,
  a_processar: 409,
  reserva_expirada: 409,
  por_confirmar: 409,
  chave_invalida: 502,
  sem_credito: 502,
  limite_da_conta: 502,
  sem_permissao: 502,
  recusado: 502,
  resposta_cortada: 502,
  sobrecarregado: 503,
  servico_indisponivel: 503,
  sem_rede: 504,
  tempo_esgotado: 504,
  desconhecido: 502
};

function falha(status: number, erro: ErroGeracao, entregavelId: string | null = null): ResultadoGeracao {
  return { ok: false, status, erro, entregavelId };
}

function erroDaIA(e: ErroIA, entregavelId: string | null, mensagem?: string | null): ResultadoGeracao {
  const { codigo, acao, tentarDeNovo } = e;
  return falha(ESTADO_HTTP_IA[codigo] ?? 500, { codigo, mensagem: mensagem || e.mensagem, acao, tentarDeNovo }, entregavelId);
}

export const ERROS_GERACAO = {
  contexto: (motivo: string): ErroGeracao => ({ codigo: "contexto_nao_suportado", mensagem: motivo, acao: "Use o contexto padrão.", tentarDeNovo: false }),
  oferta: { codigo: "oferta_nao_encontrada", mensagem: "Esta oferta já não existe.", acao: "Volte à lista de ofertas.", tentarDeNovo: false },
  prejuizo: (mensagem: string): ErroGeracao => ({ codigo: "prejuizo", mensagem, acao: "Edite a oferta e tente de novo. Nada foi gasto.", tentarDeNovo: false }),
  reserva: (mensagem: string): ErroGeracao => ({ codigo: "reserva_excedida", mensagem, acao: "Edite o produto ou a oferta. Nada foi gasto.", tentarDeNovo: false }),
  emCurso: {
    codigo: "geracao_em_curso",
    mensagem: "Já há textos a ser gerados para esta oferta.",
    acao: "Aguarde o fim da geração ou interrompa-a.",
    tentarDeNovo: true
  },
  grupo: { codigo: "grupo_nao_encontrado", mensagem: "Não encontrámos a versão a corrigir.", acao: "Recarregue a página.", tentarDeNovo: false },
  limiteCorrecoes: {
    codigo: "limite_correcoes",
    mensagem: MENSAGEM_LIMITE_CORRECOES,
    acao: "Aprove ou rejeite a versão atual.",
    tentarDeNovo: false
  },
  limiteTentativas: {
    codigo: "limite_tentativas",
    mensagem: MENSAGEM_LIMITE_TENTATIVAS,
    acao: "Reveja a oferta e comece uma geração nova.",
    tentarDeNovo: false
  },
  transicao: { codigo: "transicao_invalida", mensagem: "Esta versão já não aceita este pedido.", acao: "Recarregue a página.", tentarDeNovo: false },
  chave: { codigo: "pedido_invalido", mensagem: "Pedido repetido com dados diferentes. Nada foi gasto.", acao: "Recarregue a página e tente de novo.", tentarDeNovo: true },
  base: {
    codigo: "base_de_dados",
    mensagem: "Não foi possível registar a geração na base de dados.",
    acao: "Verifique a ligação à internet e tente de novo.",
    tentarDeNovo: true
  },
  invalida: (motivo: string): ErroGeracao => ({ codigo: "resposta_invalida", mensagem: motivo, acao: "Tente de novo (nova tentativa).", tentarDeNovo: true }),
  interrompido: { codigo: "interrompido", mensagem: "Geração interrompida. O custo já gasto ficou registado.", acao: "Pode gerar de novo quando quiser.", tentarDeNovo: true },
  falhou: (motivo: string | null): ErroGeracao => ({
    codigo: "falhou",
    mensagem: motivo ? `A geração falhou: ${motivo}` : "A geração falhou.",
    acao: "Tente de novo (nova tentativa).",
    tentarDeNovo: true
  })
} as const;

function erroDeCriacao(e: ErroEscrita): ResultadoGeracao | null {
  switch (e.codigo) {
    case "oferta_nao_encontrada":
      return falha(404, ERROS_GERACAO.oferta);
    case "grupo_nao_encontrado":
      return falha(404, ERROS_GERACAO.grupo);
    case "geracao_em_curso":
      return falha(409, ERROS_GERACAO.emCurso);
    case "limite_correcoes":
      return falha(409, ERROS_GERACAO.limiteCorrecoes);
    case "limite_tentativas":
      return falha(409, ERROS_GERACAO.limiteTentativas);
    case "transicao_invalida":
    case "versao_nao_viva":
      return falha(409, ERROS_GERACAO.transicao);
    case "chave_idempotencia_reutilizada":
      return falha(400, ERROS_GERACAO.chave);
    default:
      return null;
  }
}

function textoDaResposta(r: RespostaIA): string {
  return r.content
    .flatMap((b) => (b.type === "text" && typeof b.text === "string" ? [b.text] : []))
    .join("")
    .trim();
}

function pedidoIdDe(valor: unknown): string | null {
  if (valor && typeof valor === "object") {
    const id = (valor as { requestID?: unknown; _request_id?: unknown }).requestID ?? (valor as { _request_id?: unknown })._request_id;
    if (typeof id === "string" && id) return id.slice(0, 200);
  }
  return null;
}

/**
 * Instruções do Copywriter e reserva da geração (pura). Usada pela geração e pela
 * pré-visualização do botão ("≈ $X", máximo autorizado), para que os dois valores coincidam.
 */
export function planoDaGeracao(
  dados: DadosGeracao,
  contexto: ContextoMercado,
  correcao: { comentario: string; conteudoAnterior: ConteudoCopy | null } | null = null
) {
  const instrucoes = instrucoesCopywriter({
    produto: dados.produto,
    oferta: dados.oferta,
    marca: dados.marca,
    preferencias: dados.preferencias.map((p) => p.texto),
    correcao,
    contexto
  });
  const entradaRevisor = { produto: dados.produto, oferta: dados.oferta, marca: dados.marca, contexto };
  const plano = planearReserva(tokensDoPedido(instrucoes), tokensRevisorPiorCaso(entradaRevisor));
  return { instrucoes, entradaRevisor, plano };
}

/** O que o utilizador vê antes de carregar em "Gerar textos" (resumo do botão, princípio 7). */
export type PrevisaoGeracao = {
  /** Bloqueio financeiro (margem ≤ 0): a geração não corre e nada é gasto. */
  bloqueio: string | null;
  avisos: string[];
  /** Custo típico estimado (≈). */
  estimadoUsd: number;
  /** Máximo autorizado (reserva ao preço conservador): nunca se gasta mais do que isto. */
  maximoUsd: number;
  /** A reserva cabe no limite por execução. */
  cabe: boolean;
  motivo: string | null;
};

/** Pré-visualização de uma geração inicial (pura, sem escrita e sem IA). */
export function previsaoGeracao(dados: DadosGeracao, contexto: ContextoMercado = CONTEXTO_PADRAO): PrevisaoGeracao {
  const v = verificarOferta(dados.produto, dados.oferta);
  const { plano } = planoDaGeracao(dados, contexto);
  return {
    bloqueio: v.bloqueio,
    avisos: v.avisos,
    estimadoUsd: plano.estimadoUsd,
    maximoUsd: plano.totalUsd,
    cabe: plano.cabe,
    motivo: plano.cabe ? null : plano.motivo ?? "Reserva acima do limite."
  };
}

/** Resultado de um pedido repetido (mesma chave): devolve o estado guardado, sem chamar a IA. */
function resultadoRepetido(v: VersaoLida | null, avisos: string[]): ResultadoGeracao {
  if (!v) return falha(409, erroIA("a_processar"));
  switch (v.estado) {
    case "rascunho":
    case "em_revisao":
      return falha(409, erroIA("a_processar"), v.id);
    case "falhou":
      return falha(502, ERROS_GERACAO.falhou(v.motivoFalha), v.id);
    default:
      return {
        ok: true,
        entregavel: { id: v.id, grupoId: v.grupoId, versao: v.versao, estado: v.estado },
        parecer: v.parecer,
        custoUsd: 0,
        repetida: true,
        avisos
      };
  }
}

/** Pedido de correção enviado à IA: o comentário do utilizador e/ou os motivos do Revisor. */
export function textoDaCorrecao(comentario: string | null | undefined, anterior: VersaoLida | null): string {
  const partes: string[] = [];
  if (comentario?.trim()) partes.push(comentario.trim());
  const p = anterior?.parecer;
  if (p && p.resultado === "reprovado") {
    for (const f of p.regras.termosRisco) partes.push(`${f.campo}: retirar "${f.encontrado}" (${f.motivo})`);
    for (const f of p.regras.palavrasProibidasMarca) partes.push(`${f.campo}: não usar "${f.palavra}"`);
    for (const f of p.regras.precosDivergentes) partes.push(`${f.campo}: "${f.encontrado}" — o preço tem de ser ${f.esperado}`);
    for (const m of p.ia?.motivos ?? []) partes.push(`${m.campo}: ${m.motivo}${m.sugestao ? ` (sugestão: ${m.sugestao})` : ""}`);
  }
  return partes.join("\n").slice(0, 4000);
}

export async function gerarCopy(pedido: PedidoGeracao, deps: DependenciasGeracao): Promise<ResultadoGeracao> {
  const registar = deps.registar ?? ((m: string) => console.error(m));
  const { userId } = pedido;

  // 1. Contexto (só AO / pt-AO / AOA no MVP).
  const ctx = validarContexto(pedido.contexto ?? CONTEXTO_PADRAO);
  if (!ctx.ok) return falha(422, ERROS_GERACAO.contexto(ctx.motivo));
  const contexto = ctx.contexto;

  // 2. Dados do utilizador, lidos com a sessão (RLS).
  const dados = await deps.carregar(pedido.ofertaId);
  if (!dados) return falha(404, ERROS_GERACAO.oferta);

  // 3. Verificação financeira (custo zero).
  const verificacao = verificarOferta(dados.produto, dados.oferta);
  if (verificacao.bloqueio) return falha(422, ERROS_GERACAO.prejuizo(verificacao.bloqueio));
  const avisos = verificacao.avisos;

  // 4. Versão anterior (correção) e instruções.
  let anterior: VersaoLida | null = null;
  if (pedido.motivo !== "inicial") {
    if (!pedido.grupoId) return falha(400, ERROS_GERACAO.grupo);
    anterior = await deps.versaoViva(pedido.grupoId);
    if (!anterior || anterior.ofertaId !== pedido.ofertaId) return falha(404, ERROS_GERACAO.grupo);
  }
  const correcao =
    pedido.motivo === "correcao"
      ? { comentario: textoDaCorrecao(pedido.comentario, anterior), conteudoAnterior: anterior?.conteudo ?? null }
      : null;
  const { instrucoes, entradaRevisor, plano } = planoDaGeracao(dados, contexto, correcao);
  if (!plano.cabe) return falha(422, ERROS_GERACAO.reserva(plano.motivo ?? "Reserva acima do limite."));

  // 5. Configuração (antes de qualquer escrita).
  if (deps.modo === "real" && !deps.chaveConfigurada) return erroDaIA(erroIA("sem_chave"), null);
  if (!deps.financeiro) return erroDaIA(erroIA("registo_indisponivel"), null);
  const base = deps.financeiro;

  // 6. Versão (idempotente pela chave do clique; uma geração em curso por oferta).
  const contextoGeracao = {
    versaoEsquema: 1,
    modelo: deps.modo === "simulado" ? "simulado" : MODELO_PADRAO,
    marcaId: dados.marca?.id ?? null,
    preferencias: dados.preferencias.map((p) => p.id),
    reservaUsd: { copywriter: plano.copywriterUsd, revisor: plano.revisorUsd, total: plano.totalUsd },
    estimadoUsd: plano.estimadoUsd,
    avisos
  };
  const criar = () =>
    criarVersao(base, {
      userId,
      ofertaId: pedido.ofertaId,
      chave: pedido.chave,
      motivo: pedido.motivo,
      grupoId: pedido.grupoId,
      contextoGeracao
    });
  let versao: Awaited<ReturnType<typeof criarVersao>>;
  try {
    versao = await criar();
  } catch (e) {
    if (!(e instanceof ErroEscrita)) throw e;
    if (e.codigo !== "geracao_em_curso") {
      const r = erroDeCriacao(e);
      if (r) return r;
      throw e;
    }
    // Uma versão presa (processo terminado a meio) não pode bloquear a oferta para sempre.
    const presa = await deps.versaoEmCurso(pedido.ofertaId);
    if (!presa || deps.agora().getTime() - Date.parse(presa.atualizadoEm) <= VALIDADE_RESERVA_MS) {
      return falha(409, ERROS_GERACAO.emCurso, presa?.id ?? null);
    }
    await marcarFalha(base, { userId, entregavelId: presa.id, motivo: "geração anterior sem resposta há mais de 10 minutos" });
    registar(`[ia] versão ${presa.id} presa em ${presa.estado}: marcada como falhou.`);
    try {
      versao = await criar();
    } catch (e2) {
      const r = e2 instanceof ErroEscrita ? erroDeCriacao(e2) : null;
      if (r) return r;
      throw e2;
    }
  }
  if (versao.repetida) return resultadoRepetido(await deps.versaoPorId(versao.id), avisos);
  const entregavelId = versao.id;

  // A partir daqui, qualquer saída sem sucesso fecha as execuções abertas e marca a versão.
  const abertas = new Map<string, "pendente" | "em_curso">();
  let custoTotal = 0;

  const aviso = (op: string) => (erro: unknown, tentativa: number) =>
    registar(`[ia] ${op} (versão ${entregavelId}) falhou (tentativa ${tentativa}/2): ${erro instanceof Error ? erro.message : String(erro)}`);

  async function fecharSemConsumo(id: string, motivo: string) {
    try {
      await comUmaRepeticao(() => falharExecucao(base, { id, userId, erro: motivo, consumiu: "nao" }), aviso("falhar_execucao"));
    } catch (e) {
      registar(`[ia] falhar_execucao ${id} recusado: ${e instanceof Error ? e.message : String(e)}`);
    }
    abertas.delete(id);
  }

  async function fecharTodas(motivo: string) {
    for (const [id, estado] of [...abertas]) {
      if (estado === "pendente") await fecharSemConsumo(id, motivo);
      else {
        // Em curso sem resposta conhecida: consumo desconhecido (custo assumido = reserva).
        try {
          await comUmaRepeticao(() => falharExecucao(base, { id, userId, erro: motivo, consumiu: "desconhecido" }), aviso("falhar_execucao"));
        } catch (e) {
          registar(`[ia] falhar_execucao ${id} recusado: ${e instanceof Error ? e.message : String(e)}`);
        }
        abertas.delete(id);
      }
    }
  }

  async function falharVersao(motivo: string) {
    try {
      await comUmaRepeticao(() => marcarFalha(base, { userId, entregavelId, motivo }), aviso("marcar_falha"));
    } catch (e) {
      registar(`[ia] marcar_falha ${entregavelId} recusado: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  async function terminarComFalha(motivo: string, resultado: ResultadoGeracao): Promise<ResultadoGeracao> {
    await fecharTodas(motivo);
    await falharVersao(motivo);
    return resultado;
  }

  /** Versão marcada como falhou por outro pedido (Interromper)? */
  async function foiInterrompida(e: unknown): Promise<boolean> {
    if (!(e instanceof ErroEscrita) || e.codigo !== "transicao_invalida") return false;
    const atual = await deps.versaoPorId(entregavelId);
    return atual?.estado === "falhou";
  }

  /** Uma chamada à IA de uma execução já iniciada. Devolve a resposta ou o resultado da falha. */
  async function chamar(execId: string, p: PedidoIA): Promise<{ resposta: RespostaIA } | { falhou: ResultadoGeracao }> {
    try {
      return { resposta: await deps.chamarIA(p) };
    } catch (erro) {
      const classificado = classificarErroIA(erro);
      try {
        await comUmaRepeticao(
          () =>
            falharExecucao(base, {
              id: execId,
              userId,
              erro: `${classificado.codigo}: ${detalheTecnico(erro)}`,
              consumiu: consumoDoErro(erro),
              pedidoAnthropicId: pedidoIdDe(erro)
            }),
          aviso("falhar_execucao")
        );
      } catch (e) {
        registar(`[ia] falhar_execucao ${execId} recusado: ${e instanceof Error ? e.message : String(e)}`);
      }
      abertas.delete(execId);
      return { falhou: await terminarComFalha(classificado.mensagem, erroDaIA(classificado, entregavelId)) };
    }
  }

  /** Regista o consumo de uma resposta: concluída (válida) ou falhou com custo (inválida). */
  async function registarConsumo(execId: string, r: RespostaIA, valida: boolean, motivo: string | null): Promise<number> {
    const pedidoAnthropicId = typeof r._request_id === "string" && r._request_id ? r._request_id.slice(0, 200) : null;
    let custo: ReturnType<typeof custoDaResposta>;
    try {
      custo = custoDaResposta(r.usage, MODELO_PADRAO, r.model);
    } catch (erro) {
      await comUmaRepeticao(
        () => falharExecucao(base, { id: execId, userId, erro: `desconhecido: tokens inválidos (${detalheTecnico(erro)})`, consumiu: "desconhecido", pedidoAnthropicId }),
        aviso("falhar_execucao")
      );
      abertas.delete(execId);
      throw new Error("tokens inválidos na resposta da IA");
    }
    const modelo = r.model.slice(0, 80) || MODELO_PADRAO;
    const fim = valida
      ? await comUmaRepeticao(
          () => concluirExecucao(base, { id: execId, userId, modelo, tokensEntrada: custo.tokensEntrada, tokensSaida: custo.tokensSaida, custoUsd: custo.custoUsd, pedidoAnthropicId }),
          aviso("concluir_execucao")
        )
      : await comUmaRepeticao(
          () =>
            falharExecucao(base, {
              id: execId,
              userId,
              erro: `resposta_invalida: ${motivo ?? ""}`.slice(0, 2000),
              consumiu: "sim",
              tokensEntrada: custo.tokensEntrada,
              tokensSaida: custo.tokensSaida,
              custoUsd: custo.custoUsd,
              pedidoAnthropicId
            }),
          aviso("falhar_execucao")
        );
    abertas.delete(execId);
    if (valida && !(fim && (fim.ok || fim.motivo === "ja_concluida"))) {
      throw new Error(`concluir_execucao não confirmado (${fim?.motivo ?? "sem resposta"})`);
    }
    custoTotal += custo.custoUsd;
    return custo.custoUsd;
  }

  try {
    // 7. Reservar as duas execuções antes da primeira chamada.
    const reservar = (agente: string, papel: "copywriter" | "revisor", custo: number) =>
      reservarExecucao(base, {
        userId,
        agente,
        tipo: TIPO_GERACAO,
        modelo: MODELO_PADRAO,
        custoReservadoUsd: custo,
        chaveIdempotencia: chaveDerivada(pedido.chave, papel)
      });
    const rCopy: Reserva = await reservar(AGENTE_COPYWRITER, "copywriter", plano.copywriterUsd);
    if (rCopy.permitido) abertas.set(rCopy.id, "pendente");
    const rRev: Reserva | null = rCopy.permitido ? await reservar(AGENTE_REVISOR, "revisor", plano.revisorUsd) : null;
    if (rRev?.permitido) abertas.set(rRev.id, "pendente");
    if (!rCopy.permitido || !rRev?.permitido) {
      const mensagem = (!rCopy.permitido ? rCopy.mensagem : rRev?.mensagem) ?? null;
      return terminarComFalha(mensagem ?? "limite de gasto atingido", erroDaIA(erroIA("limite_do_vendaflow"), entregavelId, mensagem));
    }
    const copyId = rCopy.id;
    const revId = rRev.id;

    // 8. Ligar as execuções à versão.
    await ligarExecucao(base, { userId, execucaoId: copyId, entregavelId });
    await ligarExecucao(base, { userId, execucaoId: revId, entregavelId });

    // 9. Copywriter.
    const inicio = await iniciarExecucao(base, { id: copyId, userId });
    if (!inicio.ok) {
      const codigo = inicio.motivo === "reserva_expirada" ? "reserva_expirada" : "a_processar";
      return terminarComFalha(`iniciar recusado: ${inicio.motivo ?? "?"}`, erroDaIA(erroIA(codigo), entregavelId));
    }
    abertas.set(copyId, "em_curso");
    const c = await chamar(copyId, pedidoCopywriter(instrucoes));
    if ("falhou" in c) return c.falhou;

    const lido = interpretarRespostaCopy({ stopReason: c.resposta.stop_reason, texto: textoDaResposta(c.resposta) });
    await registarConsumo(copyId, c.resposta, lido.ok, lido.ok ? null : lido.motivo);
    if (!lido.ok) return terminarComFalha(lido.motivo, falha(502, ERROS_GERACAO.invalida(lido.motivo), entregavelId));
    const conteudo = lido.valor;

    try {
      await gravarConteudo(base, { userId, entregavelId, conteudo, execucaoId: copyId });
    } catch (e) {
      if (await foiInterrompida(e)) {
        await fecharTodas(MOTIVO_INTERROMPIDO);
        return falha(409, ERROS_GERACAO.interrompido, entregavelId);
      }
      throw e;
    }

    // 10. Revisor: camada 1 (regras); a IA só corre se as regras passarem.
    const regras = aplicarRegras({
      conteudo,
      tipoProduto: dados.produto.tipo,
      palavrasProibidas: dados.marca?.palavrasProibidas ?? [],
      precoOferta: dados.oferta.precoOferta,
      quantidade: dados.oferta.quantidade,
      contexto
    });
    let parecer: ParecerRevisor;
    let revisorExecucaoId: string | null = null;
    if (totalFalhas(regras) > 0) {
      await fecharSemConsumo(revId, "não necessário: as regras já reprovaram o texto");
      parecer = montarParecer(regras, null, deps.agora());
    } else {
      const inicioRev = await iniciarExecucao(base, { id: revId, userId });
      if (!inicioRev.ok) {
        const codigo = inicioRev.motivo === "reserva_expirada" ? "reserva_expirada" : "a_processar";
        return terminarComFalha(`iniciar recusado: ${inicioRev.motivo ?? "?"}`, erroDaIA(erroIA(codigo), entregavelId));
      }
      abertas.set(revId, "em_curso");
      const r = await chamar(revId, pedidoRevisor(instrucoesRevisor({ ...entradaRevisor, conteudo })));
      if ("falhou" in r) return r.falhou;
      const ia = interpretarRespostaRevisor({ stopReason: r.resposta.stop_reason, texto: textoDaResposta(r.resposta) });
      await registarConsumo(revId, r.resposta, ia.ok, ia.ok ? null : ia.motivo);
      if (!ia.ok) return terminarComFalha(ia.motivo, falha(502, ERROS_GERACAO.invalida(ia.motivo), entregavelId));
      parecer = montarParecer(regras, ia.valor, deps.agora());
      revisorExecucaoId = revId;
    }

    let estado: EstadoEntregavel;
    try {
      estado = await gravarParecer(base, { userId, entregavelId, parecer, revisorExecucaoId });
    } catch (e) {
      if (await foiInterrompida(e)) return falha(409, ERROS_GERACAO.interrompido, entregavelId);
      throw e;
    }

    return {
      ok: true,
      entregavel: { id: entregavelId, grupoId: versao.grupoId, versao: versao.versao, estado },
      parecer,
      custoUsd: Math.round(custoTotal * 1e6) / 1e6,
      repetida: false,
      avisos
    };
  } catch (erro) {
    registar(`[ia] geração ${entregavelId} falhou: ${erro instanceof Error ? erro.message : String(erro)}`);
    return terminarComFalha(`erro interno: ${erro instanceof Error ? erro.message : String(erro)}`, falha(500, ERROS_GERACAO.base, entregavelId));
  }
}
