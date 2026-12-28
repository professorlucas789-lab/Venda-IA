"use client";

// Apresentação dos textos com IA de uma oferta (plano 1B4). Sem pedidos HTTP: recebe o estado e
// as ações por props (o contentor está em textos-ia.tsx), para poder ser testada sem rede.

import { useState } from "react";
import { formatarUsd } from "@/lib/ia/custos";
import {
  acoesDaVersao,
  botaoGerar,
  emCurso,
  grupoAtual,
  motivosDoParecer,
  ROTULO_ESTADO,
  rotuloComCusto,
  textoObjecoes,
  type DisponibilidadeUI,
  type ErroUI,
  type PrevisaoUI,
  type VersaoUI
} from "@/lib/ia/copy/interface";
import { COMENTARIO_MAX } from "@/lib/ia/copy/pedido-http";
import { BotaoCopiar } from "@/components/ui/botao-copiar";

export type Ocupado = null | "gerar" | "decidir" | "interromper";
export type DecisaoComComentario = "corrigir" | "rejeitar";

export type AcoesPainel = {
  gerar(motivo: "inicial" | "correcao" | "nova_tentativa", grupoId: string | null): void;
  decidir(id: string, decisao: "aprovar" | DecisaoComComentario, comentario: string | null, lembrar: boolean): void;
  interromper(id: string): void;
  recarregar(): void;
};

export type PropsPainel = {
  estado: "a_carregar" | "erro" | "pronto";
  versoes: VersaoUI[];
  /** `ofertas.atualizado_em` lido da base; null quando não se conseguiu ler. */
  ofertaAtualizadaEm: string | null;
  previsao: PrevisaoUI | null;
  ia: DisponibilidadeUI | null;
  ocupado: Ocupado;
  erro: ErroUI | null;
  acoes: AcoesPainel;
  /** Só para testes: abre o formulário de corrigir ou rejeitar. */
  formularioInicial?: DecisaoComComentario | null;
};

export type AtualidadeTextos = "sem_alteracao_registada" | "oferta_alterada" | "desconhecida";

/**
 * A oferta foi gravada depois de esta versão nascer? As duas datas são da base: `criado_em` da versão
 * é imutável e `atualizado_em` da oferta avança em cada gravação e nunca recua, por isso mudar um campo
 * e repô-lo (A → B → A) continua a contar como alteração.
 *
 * O que isto NÃO prova: que a alteração foi material (também conta mudar só o número de WhatsApp ou
 * guardar sem mudar nada), nem que os textos estão atuais (as alterações ao produto não entram).
 * Por isso só avisa: bloquear a aprovação exige o contador de revisão material da base (H1).
 */
export function atualidadeDosTextos(versaoCriadaEm: string, ofertaAtualizadaEm: string | null): AtualidadeTextos {
  const versao = Date.parse(versaoCriadaEm);
  const oferta = ofertaAtualizadaEm === null ? Number.NaN : Date.parse(ofertaAtualizadaEm);
  if (Number.isNaN(versao) || Number.isNaN(oferta)) return "desconhecida";
  return oferta >= versao ? "oferta_alterada" : "sem_alteracao_registada";
}

const BOTAO_PRINCIPAL =
  "inline-flex w-full justify-center rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";
const BOTAO_SECUNDARIO =
  "inline-flex w-full justify-center rounded-full border border-border px-5 py-3 text-sm font-semibold hover:bg-panel-strong disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";
const BOTAO_PERIGO =
  "inline-flex w-full justify-center rounded-full border border-red-500/50 px-5 py-3 text-sm font-semibold text-red-300 hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto";

function Erro({ erro, onTentar }: { erro: ErroUI; onTentar?: () => void }) {
  return (
    <div role="alert" data-testid="ia-erro" className="grid gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
      <p className="font-semibold">{erro.mensagem}</p>
      {erro.acao && <p>{erro.acao}</p>}
      {onTentar && (
        <button type="button" onClick={onTentar} className="justify-self-start text-sm font-semibold underline">
          Tentar de novo
        </button>
      )}
    </div>
  );
}

function Bloco({ titulo, texto, testId }: { titulo: string; texto: string; testId: string }) {
  return (
    <div className="grid grid-cols-1 gap-2 rounded-2xl border border-border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-semibold">{titulo}</h4>
        <BotaoCopiar texto={texto} />
      </div>
      <p data-testid={testId} className="whitespace-pre-line break-words text-sm">
        {texto}
      </p>
    </div>
  );
}

function Conteudo({ versao }: { versao: VersaoUI }) {
  const c = versao.conteudo;
  if (!c) return null;
  return (
    <div className="grid grid-cols-1 gap-3" data-testid="ia-conteudo">
      <div className="grid grid-cols-1 gap-2 rounded-2xl border border-border bg-background p-4">
        <h4 className="text-sm font-semibold">Headlines</h4>
        <ul className="grid grid-cols-1 gap-3" data-testid="ia-headlines">
          {c.headlines.map((h, i) => (
            <li key={`${i}-${h}`} className="flex flex-wrap items-start justify-between gap-2">
              <span className="min-w-0 flex-1 break-words text-sm">{h}</span>
              <BotaoCopiar texto={h} />
            </li>
          ))}
        </ul>
      </div>
      <Bloco titulo="Anúncio curto" texto={c.anuncioCurto} testId="ia-anuncio-curto" />
      <Bloco titulo="Anúncio longo" texto={c.anuncioLongo} testId="ia-anuncio-longo" />
      <Bloco titulo="Mensagem inicial no WhatsApp" texto={c.mensagemWhatsapp} testId="ia-mensagem-whatsapp" />
      <Bloco titulo="Respostas a objeções" texto={textoObjecoes(c)} testId="ia-objecoes" />
    </div>
  );
}

function AvisoAtualidade({ versao, ofertaAtualizadaEm }: { versao: VersaoUI; ofertaAtualizadaEm: string | null }) {
  // Sem textos, a gerar ou já rejeitada: não há nada que se possa usar por engano.
  if (!versao.conteudo || emCurso(versao.estado) || versao.estado === "rejeitado") return null;
  const atualidade = atualidadeDosTextos(versao.criadoEm, ofertaAtualizadaEm);
  if (atualidade === "sem_alteracao_registada") return null;
  const alterada = atualidade === "oferta_alterada";
  return (
    <div
      role="alert"
      data-testid={alterada ? "ia-oferta-alterada" : "ia-atualidade-desconhecida"}
      className="grid gap-1 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200"
    >
      <p className="font-semibold">Este texto pode estar desatualizado. Reveja as condições comerciais antes de o utilizar.</p>
      <p>
        {alterada
          ? "A oferta foi guardada depois de estes textos serem gerados."
          : "Não foi possível confirmar se a oferta mudou depois de estes textos serem gerados. Recarregue a página."}
      </p>
      {versao.estado === "aprovado" && <p>A aprovação destes textos não confirma as condições atuais da oferta.</p>}
    </div>
  );
}

function Parecer({ versao }: { versao: VersaoUI }) {
  const p = versao.parecer;
  if (!p) return null;
  const motivos = motivosDoParecer(p);
  if (p.resultado === "aprovado" && motivos.length === 0) {
    return (
      <p data-testid="ia-parecer" className="rounded-2xl border border-accent/40 bg-accent/10 p-3 text-sm">
        O Revisor verificou os textos e não encontrou problemas.
      </p>
    );
  }
  return (
    <div data-testid="ia-parecer" className="grid gap-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200">
      <p className="font-semibold">{p.resultado === "aprovado" ? "O Revisor aprovou, com notas:" : "O Revisor encontrou problemas:"}</p>
      <ul className="grid list-disc gap-1 pl-5">
        {motivos.map((m) => (
          <li key={m} className="break-words">
            {m}
          </li>
        ))}
      </ul>
    </div>
  );
}

function FormularioDecisao({
  tipo,
  desativado,
  onConfirmar,
  onCancelar
}: {
  tipo: DecisaoComComentario;
  desativado: boolean;
  onConfirmar(comentario: string, lembrar: boolean): void;
  onCancelar(): void;
}) {
  const [comentario, setComentario] = useState("");
  const [lembrar, setLembrar] = useState(false);
  const vazio = comentario.trim() === "";
  const corrigir = tipo === "corrigir";
  return (
    <form
      data-testid={`ia-form-${tipo}`}
      className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-background p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!vazio) onConfirmar(comentario.trim(), lembrar);
      }}
    >
      <label className="grid gap-1 text-sm">
        <span className="font-semibold">{corrigir ? "O que quer mudar?" : "Porque rejeita esta versão?"}</span>
        <textarea
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          maxLength={COMENTARIO_MAX}
          rows={3}
          required
          className="w-full rounded-xl border border-border bg-panel p-3 text-sm"
          placeholder={corrigir ? "Ex.: mais curto e sem pontos de exclamação" : "Ex.: o tom não combina com a marca"}
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={lembrar} onChange={(e) => setLembrar(e.target.checked)} className="mt-1" />
        <span>Lembrar isto nas próximas gerações</span>
      </label>
      {vazio && <p className="text-xs text-muted">{corrigir ? "Escreva o que quer mudar para continuar." : "Escreva o motivo para continuar."}</p>}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="submit" disabled={vazio || desativado} className={corrigir ? BOTAO_PRINCIPAL : BOTAO_PERIGO}>
          {corrigir ? "Pedir correção" : "Rejeitar versão"}
        </button>
        <button type="button" onClick={onCancelar} className={BOTAO_SECUNDARIO}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function PainelTextosIA({ estado, versoes, ofertaAtualizadaEm, previsao, ia, ocupado, erro, acoes, formularioInicial = null }: PropsPainel) {
  const [formulario, setFormulario] = useState<DecisaoComComentario | null>(formularioInicial);

  if (estado === "a_carregar") {
    return <p className="text-sm text-muted" data-testid="ia-a-carregar">A carregar os textos com IA…</p>;
  }
  if (estado === "erro") {
    return erro ? <Erro erro={erro} onTentar={acoes.recarregar} /> : null;
  }

  const grupo = grupoAtual(versoes);
  const botao = botaoGerar({ previsao, ia, grupo });
  const a = grupo ? acoesDaVersao(grupo) : null;
  const viva = grupo?.viva ?? null;
  const ocupadoAgora = ocupado !== null;
  const aGerar = ocupado === "gerar" || ocupado === "decidir" || (viva !== null && emCurso(viva.estado));

  return (
    <div className="grid grid-cols-1 gap-4" data-testid="ia-textos">
      {ia?.disponivel && ia.modo === "simulado" && (
        <p className="justify-self-start rounded-full bg-panel-strong px-3 py-1 text-xs text-muted" data-testid="ia-simulada">
          IA simulada: sem custo, textos de teste
        </p>
      )}

      {botao.visivel && (
        <div className="grid grid-cols-1 gap-3" data-testid="ia-resumo">
          {previsao?.bloqueio && (
            <p role="alert" data-testid="ia-bloqueio" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-red-300">
              {previsao.bloqueio}
            </p>
          )}
          {previsao && previsao.avisos.length > 0 && (
            <ul data-testid="ia-avisos" className="grid list-disc gap-1 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 pl-8 text-sm text-amber-200">
              {previsao.avisos.map((av) => (
                <li key={av} className="break-words">
                  {av}
                </li>
              ))}
            </ul>
          )}
          <button
            type="button"
            data-testid="ia-gerar"
            disabled={!botao.ativo || ocupadoAgora}
            onClick={() => acoes.gerar("inicial", null)}
            className={BOTAO_PRINCIPAL}
          >
            {ocupado === "gerar" ? "A gerar…" : botao.rotulo}
          </button>
          {previsao && previsao.maximoUsd > 0 && !previsao.bloqueio && (
            <p className="text-xs text-muted" data-testid="ia-maximo">
              Máximo autorizado: {formatarUsd(previsao.maximoUsd)} por geração. Nunca se gasta mais do que isto; o custo real fica registado.
            </p>
          )}
          {botao.motivo && !previsao?.bloqueio && (
            <p className="text-sm text-muted" data-testid="ia-motivo">
              {botao.motivo}
            </p>
          )}
        </div>
      )}

      {aGerar && (!viva || !emCurso(viva.estado)) && (
        <p className="text-sm text-muted" data-testid="ia-a-preparar">
          A preparar a geração… pode demorar até 2 minutos.
        </p>
      )}

      {erro && <Erro erro={erro} />}

      {viva && (
        <article className="grid grid-cols-1 gap-3 rounded-2xl border border-border bg-panel p-4" data-testid="ia-versao">
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-semibold">
              Versão {viva.versao}
              {viva.motivoVersao === "correcao" ? " (correção)" : viva.motivoVersao === "nova_tentativa" ? " (nova tentativa)" : ""}
            </h3>
            <span className="text-sm text-muted" data-testid="ia-estado">
              {ROTULO_ESTADO[viva.estado]}
            </span>
          </header>
          <p className="text-xs text-muted" data-testid="ia-custo">
            Custo desta versão: {formatarUsd(viva.custos.efetivoUsd)}
            {grupo && grupo.anteriores.length > 0 ? ` · total com as anteriores: ${formatarUsd(grupo.custoGrupoUsd)}` : ""}
          </p>

          {emCurso(viva.estado) && <p className="text-sm">Pode demorar até 2 minutos. Pode sair desta página: o resultado fica guardado.</p>}
          {viva.estado === "falhou" && viva.motivoFalha && (
            <p className="text-sm text-red-300" data-testid="ia-motivo-falha">
              {viva.motivoFalha}
            </p>
          )}
          {viva.comentario && viva.estado !== "falhou" && <p className="text-sm text-muted">O seu comentário: {viva.comentario}</p>}

          <AvisoAtualidade versao={viva} ofertaAtualizadaEm={ofertaAtualizadaEm} />
          <Parecer versao={viva} />
          <Conteudo versao={viva} />

          {a?.aviso && (
            <p className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-200" data-testid="ia-aviso-limite">
              {a.aviso}
            </p>
          )}

          {formulario && viva && (
            <FormularioDecisao
              tipo={formulario}
              desativado={ocupadoAgora}
              onCancelar={() => setFormulario(null)}
              onConfirmar={(comentario, lembrar) => {
                acoes.decidir(viva.id, formulario, comentario, lembrar);
                setFormulario(null);
              }}
            />
          )}

          {a && !formulario && (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap" data-testid="ia-acoes">
              {a.aprovar && (
                <button type="button" data-testid="ia-aprovar" disabled={ocupadoAgora} onClick={() => acoes.decidir(viva.id, "aprovar", null, false)} className={BOTAO_PRINCIPAL}>
                  Aprovar textos
                </button>
              )}
              {a.gerarCorrecao && (
                <button type="button" data-testid="ia-gerar-correcao" disabled={ocupadoAgora} onClick={() => acoes.gerar("correcao", viva.grupoId)} className={BOTAO_PRINCIPAL}>
                  {rotuloComCusto("Gerar correção", previsao)}
                </button>
              )}
              {a.novaTentativa && (
                <button type="button" data-testid="ia-nova-tentativa" disabled={ocupadoAgora} onClick={() => acoes.gerar("nova_tentativa", viva.grupoId)} className={BOTAO_PRINCIPAL}>
                  {rotuloComCusto("Tentar de novo", previsao)}
                </button>
              )}
              {a.corrigir && (
                <button type="button" data-testid="ia-corrigir" disabled={ocupadoAgora} onClick={() => setFormulario("corrigir")} className={BOTAO_SECUNDARIO}>
                  Pedir correção
                </button>
              )}
              {a.rejeitar && (
                <button type="button" data-testid="ia-rejeitar" disabled={ocupadoAgora} onClick={() => setFormulario("rejeitar")} className={BOTAO_PERIGO}>
                  Rejeitar
                </button>
              )}
              {a.interromper && (
                <button type="button" data-testid="ia-interromper" disabled={ocupado === "interromper"} onClick={() => acoes.interromper(viva.id)} className={BOTAO_PERIGO}>
                  {ocupado === "interromper" ? "A interromper…" : "Interromper"}
                </button>
              )}
            </div>
          )}
        </article>
      )}

      {grupo && grupo.anteriores.length > 0 && (
        <details className="rounded-2xl border border-border p-4 text-sm" data-testid="ia-historico">
          <summary className="cursor-pointer font-semibold">Versões anteriores ({grupo.anteriores.length})</summary>
          <ul className="mt-3 grid gap-2">
            {grupo.anteriores.map((v) => (
              <li key={v.id} className="flex flex-wrap justify-between gap-2 text-muted">
                <span>
                  Versão {v.versao}: {ROTULO_ESTADO[v.estado]}
                </span>
                <span>{formatarUsd(v.custos.efetivoUsd)}</span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
