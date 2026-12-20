// Base simulada para os testes da geração (sem rede). Segue as regras das funções SQL usadas
// (financeiras da etapa A e de escrita da 1B1): estados, idempotência por chave, uma geração em
// curso por oferta, limite diário, conteúdo e parecer validados, execuções imutáveis depois de
// fechadas. NÃO substitui os testes na base real (EBW/EB); serve para testar a orquestração.

import type { ClienteRpc } from "@/lib/ia/financeiro";
import type { ConteudoCopy, ParecerRevisor } from "@/lib/ia/copy/esquemas";
import type { EstadoEntregavel, MotivoVersao } from "@/lib/ia/copy/escrita";
import type { VersaoLida } from "@/lib/ia/copy/geracao";
import { validarConteudoCopy, validarParecerRevisor } from "@/lib/ia/copy/validacao";

export type ExecSim = {
  id: string;
  agente: string;
  estado: "pendente" | "em_curso" | "concluida" | "falhou" | "bloqueada_por_limite" | "por_reconciliar";
  reservado: number;
  custo: number;
  chave: string;
  entregavelId: string | null;
  erro: string | null;
  modelo: string;
};

export type VersaoSim = {
  id: string;
  grupoId: string;
  ofertaId: string;
  versao: number;
  motivo: MotivoVersao;
  estado: EstadoEntregavel;
  conteudo: ConteudoCopy | Record<string, never>;
  parecer: ParecerRevisor | null;
  comentario: string | null;
  motivoFalha: string | null;
  chave: string;
  atualizadoEm: string;
  validadoTecnica: boolean;
};

export type PreferenciaSim = { id: string; texto: string; origem: string };

let contador = 0;
function novoId(): string {
  contador += 1;
  return `00000000-0000-4000-8000-${contador.toString(16).padStart(12, "0")}`;
}

type Resposta = { data: unknown; error: { message: string; code?: string } | null };
const ok = (data: unknown): Resposta => ({ data, error: null });
const erro = (message: string, code: string): Resposta => ({ data: null, error: { message, code } });

export class BaseSimulada {
  execucoes: ExecSim[] = [];
  versoes: VersaoSim[] = [];
  preferencias: PreferenciaSim[] = [];
  decisoes: Array<{ chave: string; entregavelId: string; decisao: string; estadoNovo: string; preferenciaId: string | null }> = [];
  chamadas: string[] = [];
  /** Gasto já existente no dia (para testar o limite de $5). */
  gastoDia = 0;
  limiteDia = 5;
  ofertasDoUtilizador = new Set<string>(["oferta-1"]);
  agora = () => new Date("2026-12-21T10:00:00Z");
  /** Falha forçada numa função (ex.: simular erro de comunicação). */
  falharEm = new Map<string, Resposta | Error>();

  cliente(): ClienteRpc {
    return {
      rpc: async (funcao, a) => {
        this.chamadas.push(funcao);
        const f = this.falharEm.get(funcao);
        if (f) {
          this.falharEm.delete(funcao);
          if (f instanceof Error) throw f;
          return f;
        }
        return this.executar(funcao, a);
      }
    };
  }

  private exec(id: unknown) {
    return this.execucoes.find((e) => e.id === id);
  }

  private versao(id: unknown) {
    return this.versoes.find((v) => v.id === id);
  }

  private toque(v: VersaoSim) {
    v.atualizadoEm = this.agora().toISOString();
  }

  private executar(funcao: string, a: Record<string, unknown>): Resposta {
    switch (funcao) {
      case "reservar_execucao": {
        const repetida = this.execucoes.find((e) => e.chave === a.p_chave_idempotencia);
        if (repetida) return ok({ id: repetida.id, estado: repetida.estado, permitido: repetida.estado !== "bloqueada_por_limite", repetido: true });
        const reservado = a.p_custo_reservado as number;
        const aberto = this.execucoes
          .filter((e) => e.estado === "pendente" || e.estado === "em_curso")
          .reduce((s, e) => s + e.reservado, 0);
        const gasto = this.execucoes.reduce((s, e) => s + e.custo, 0);
        const permitido = reservado <= 0.5 && this.gastoDia + gasto + aberto + reservado <= this.limiteDia;
        const e: ExecSim = {
          id: novoId(),
          agente: a.p_agente as string,
          estado: permitido ? "pendente" : "bloqueada_por_limite",
          reservado,
          custo: 0,
          chave: a.p_chave_idempotencia as string,
          entregavelId: null,
          erro: null,
          modelo: a.p_modelo as string
        };
        this.execucoes.push(e);
        return ok({
          id: e.id,
          estado: e.estado,
          permitido,
          motivo: permitido ? null : "dia",
          mensagem: permitido ? null : "Limite diário de $5 atingido.",
          gasto_dia: this.gastoDia + gasto,
          gasto_mes: this.gastoDia + gasto,
          repetido: false
        });
      }
      case "iniciar_execucao": {
        const e = this.exec(a.p_id);
        if (!e) return erro("execucao_nao_encontrada", "P0002");
        if (e.estado !== "pendente") return ok({ ok: false, motivo: "estado_invalido", estado: e.estado });
        e.estado = "em_curso";
        return ok({ ok: true, estado: "em_curso" });
      }
      case "concluir_execucao": {
        const e = this.exec(a.p_id);
        if (!e) return erro("execucao_nao_encontrada", "P0002");
        if (e.estado === "concluida") return ok({ ok: false, motivo: "ja_concluida", estado: e.estado });
        if (e.estado !== "em_curso") return ok({ ok: false, motivo: "estado_invalido", estado: e.estado });
        e.estado = "concluida";
        e.custo = a.p_custo_estimado as number;
        e.modelo = a.p_modelo as string;
        return ok({ ok: true, estado: "concluida", excedeu_reserva: e.custo > e.reservado });
      }
      case "falhar_execucao": {
        const e = this.exec(a.p_id);
        if (!e) return erro("execucao_nao_encontrada", "P0002");
        if (e.estado === "pendente" && a.p_consumiu !== "nao") return erro("pendente_sem_consumo", "22023");
        if (e.estado !== "pendente" && e.estado !== "em_curso") return ok({ ok: false, motivo: "estado_invalido", estado: e.estado });
        e.erro = a.p_erro as string;
        if (a.p_consumiu === "desconhecido") {
          e.estado = "por_reconciliar";
          e.custo = e.reservado;
          return ok({ ok: true, estado: "por_reconciliar" });
        }
        e.estado = "falhou";
        e.custo = a.p_consumiu === "sim" ? (a.p_custo_estimado as number) : 0;
        return ok({ ok: true, estado: "falhou" });
      }
      case "criar_versao_entregavel": {
        const existente = this.versoes.find((v) => v.chave === a.p_chave_idempotencia);
        if (existente) {
          if (existente.ofertaId !== a.p_oferta_id || existente.motivo !== a.p_motivo) return erro("chave_idempotencia_reutilizada", "22023");
          return ok({ id: existente.id, grupo_id: existente.grupoId, versao: existente.versao, estado: existente.estado, produto_id: "produto-1", repetida: true });
        }
        if (!this.ofertasDoUtilizador.has(a.p_oferta_id as string)) return erro("oferta_nao_encontrada", "P0002");
        const motivo = a.p_motivo as MotivoVersao;
        let grupoId: string;
        let numero = 1;
        if (motivo === "inicial") grupoId = "";
        else {
          const viva = this.versoes.filter((v) => v.grupoId === a.p_grupo_id).sort((x, y) => y.versao - x.versao)[0];
          if (!viva || viva.ofertaId !== a.p_oferta_id) return erro("grupo_nao_encontrado", "P0002");
          if (motivo === "correcao" && viva.estado !== "corrigir") return erro("transicao_invalida: correção só a partir de corrigir", "55000");
          if (motivo === "nova_tentativa" && viva.estado !== "falhou") return erro("transicao_invalida: nova tentativa só a partir de falhou", "55000");
          const n = this.versoes.filter((v) => v.grupoId === viva.grupoId && v.motivo === motivo).length;
          if (motivo === "correcao" && n >= 3) return erro("limite_correcoes: já usou as 3 correções", "55000");
          if (motivo === "nova_tentativa" && n >= 2) return erro("limite_tentativas: já usou as 2 novas tentativas", "55000");
          grupoId = viva.grupoId;
          numero = viva.versao + 1;
        }
        if (this.versoes.some((v) => v.ofertaId === a.p_oferta_id && (v.estado === "rascunho" || v.estado === "em_revisao"))) {
          return erro("geracao_em_curso: já há textos a ser gerados para esta oferta", "55000");
        }
        const id = novoId();
        const v: VersaoSim = {
          id,
          grupoId: grupoId || id,
          ofertaId: a.p_oferta_id as string,
          versao: numero,
          motivo,
          estado: "rascunho",
          conteudo: {},
          parecer: null,
          comentario: null,
          motivoFalha: null,
          chave: a.p_chave_idempotencia as string,
          atualizadoEm: this.agora().toISOString(),
          validadoTecnica: false
        };
        this.versoes.push(v);
        return ok({ id, grupo_id: v.grupoId, versao: v.versao, estado: v.estado, produto_id: "produto-1", repetida: false });
      }
      case "ligar_execucao_entregavel": {
        const e = this.exec(a.p_execucao_id);
        if (!e) return erro("execucao_nao_encontrada", "P0002");
        if (e.entregavelId === a.p_entregavel_id) return ok({ ok: true, repetida: true });
        if (e.entregavelId) return erro("execucao_ja_ligada", "55000");
        if (e.estado !== "pendente" && e.estado !== "em_curso") return erro("execucao_fechada", "55000");
        e.entregavelId = a.p_entregavel_id as string;
        return ok({ ok: true, repetida: false });
      }
      case "gravar_conteudo_entregavel": {
        const v = this.versao(a.p_id);
        if (!v) return erro("entregavel_nao_encontrado", "P0002");
        if (v.estado !== "rascunho") return erro("transicao_invalida: o conteúdo só se grava em rascunho", "55000");
        const motivo = validarConteudoCopy(a.p_conteudo);
        if (motivo) return erro(`conteudo_invalido: ${motivo}`, "22023");
        const e = this.exec(a.p_execucao_id);
        if (!e || e.agente !== "copywriter" || e.estado !== "concluida" || e.entregavelId !== v.id) {
          return erro("execucao_invalida: falta a execução copywriter concluída e ligada a esta versão", "55000");
        }
        v.conteudo = a.p_conteudo as ConteudoCopy;
        v.estado = "em_revisao";
        this.toque(v);
        return ok({ id: v.id, estado: "em_revisao" });
      }
      case "gravar_parecer_entregavel": {
        const v = this.versao(a.p_id);
        if (!v) return erro("entregavel_nao_encontrado", "P0002");
        if (v.estado !== "em_revisao") return erro("transicao_invalida: o parecer só se grava em em_revisao", "55000");
        const motivo = validarParecerRevisor(a.p_parecer);
        if (motivo) return erro(`parecer_invalido: ${motivo}`, "22023");
        const p = a.p_parecer as ParecerRevisor;
        if (p.ia) {
          const e = this.exec(a.p_revisor_execucao_id);
          if (!e || e.agente !== "revisor" || e.estado !== "concluida" || e.entregavelId !== v.id) {
            return erro("execucao_invalida: falta a execução revisor concluída e ligada a esta versão", "55000");
          }
        } else if (a.p_revisor_execucao_id) {
          return erro("execucao_invalida: parecer sem camada de IA não tem execução do Revisor", "22023");
        }
        v.parecer = p;
        v.validadoTecnica = p.resultado === "aprovado";
        v.estado = p.resultado === "aprovado" ? "aguarda_aprovacao" : "corrigir";
        this.toque(v);
        return ok({ id: v.id, estado: v.estado, validado_tecnica: v.validadoTecnica });
      }
      case "marcar_falha_entregavel": {
        const v = this.versao(a.p_id);
        if (!v) return erro("entregavel_nao_encontrado", "P0002");
        if (v.estado === "falhou") return ok({ id: v.id, estado: "falhou", repetida: true });
        if (v.estado !== "rascunho" && v.estado !== "em_revisao") return erro("transicao_invalida: só falha uma versão em rascunho ou em revisão", "55000");
        const m = String(a.p_motivo ?? "").trim();
        if (!m || m.length > 500) return erro("motivo_obrigatorio", "22023");
        v.estado = "falhou";
        v.motivoFalha = m;
        this.toque(v);
        return ok({ id: v.id, estado: "falhou", repetida: false });
      }
      case "decidir_entregavel": {
        const repetida = this.decisoes.find((d) => d.chave === a.p_chave_idempotencia);
        if (repetida) {
          return ok({ decisao_id: "d", entregavel_id: repetida.entregavelId, decisao: repetida.decisao, estado_novo: repetida.estadoNovo, preferencia_id: repetida.preferenciaId, repetida: true });
        }
        const v = this.versao(a.p_id);
        if (!v) return erro("entregavel_nao_encontrado", "P0002");
        const d = a.p_decisao as string;
        const comentario = typeof a.p_comentario === "string" && a.p_comentario.trim() ? a.p_comentario.trim() : null;
        if (d !== "aprovar" && !comentario) return erro("comentario_obrigatorio", "22023");
        if (a.p_lembrar === true && d === "aprovar") return erro("lembrar_invalido: só ao corrigir ou rejeitar", "22023");
        let novo: EstadoEntregavel;
        if (d === "aprovar") {
          if (v.estado !== "aguarda_aprovacao") return erro("transicao_invalida: aprovar só em aguarda_aprovacao", "55000");
          if (!(v.parecer?.resultado === "aprovado" && v.validadoTecnica)) return erro("revisor_reprovou: sem parecer aprovado do Revisor", "55000");
          novo = "aprovado";
        } else if (d === "corrigir") {
          if (v.estado !== "aguarda_aprovacao") return erro("transicao_invalida: corrigir só em aguarda_aprovacao", "55000");
          novo = "corrigir";
        } else {
          if (v.estado !== "aguarda_aprovacao" && v.estado !== "corrigir") return erro("transicao_invalida: rejeitar só em aguarda_aprovacao ou corrigir", "55000");
          novo = "rejeitado";
        }
        v.estado = novo;
        if (d !== "aprovar") v.comentario = comentario;
        let preferenciaId: string | null = null;
        if (a.p_lembrar === true && comentario) {
          preferenciaId = novoId();
          this.preferencias.push({ id: preferenciaId, texto: comentario, origem: "correcao" });
        }
        this.decisoes.push({ chave: a.p_chave_idempotencia as string, entregavelId: v.id, decisao: d, estadoNovo: novo, preferenciaId });
        return ok({ decisao_id: "d", entregavel_id: v.id, decisao: d, estado_anterior: "x", estado_novo: novo, preferencia_id: preferenciaId, repetida: false });
      }
      default:
        throw new Error(`função não simulada: ${funcao}`);
    }
  }

  lida(v: VersaoSim | undefined): VersaoLida | null {
    if (!v) return null;
    return {
      id: v.id,
      grupoId: v.grupoId,
      ofertaId: v.ofertaId,
      versao: v.versao,
      estado: v.estado,
      conteudo: validarConteudoCopy(v.conteudo) === null ? (v.conteudo as ConteudoCopy) : null,
      parecer: v.parecer,
      comentario: v.comentario,
      motivoFalha: v.motivoFalha,
      atualizadoEm: v.atualizadoEm
    };
  }

  versaoPorId = async (id: string) => this.lida(this.versao(id));
  versaoViva = async (grupoId: string) =>
    this.lida(this.versoes.filter((v) => v.grupoId === grupoId).sort((x, y) => y.versao - x.versao)[0]);
  versaoEmCurso = async (ofertaId: string) =>
    this.lida(this.versoes.find((v) => v.ofertaId === ofertaId && (v.estado === "rascunho" || v.estado === "em_revisao")));
}
