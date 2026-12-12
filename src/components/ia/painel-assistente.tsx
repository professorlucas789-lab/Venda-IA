"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatarUsd } from "@/lib/ia/custos";
import type { EstadoIA } from "@/lib/ia/estado";

type Resposta =
  | { ok: true; modelo: string; custoUsd: number; resposta: string }
  | { ok: false; erro: { codigo: string; mensagem: string; acao?: string } };

function Passo({ feito, titulo, children }: { feito: boolean; titulo: string; children?: React.ReactNode }) {
  return (
    <li className="rounded-3xl border border-border bg-panel p-5">
      <div className="flex items-start gap-3">
        <span
          aria-hidden
          className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold ${
            feito ? "bg-accent text-background" : "border border-border text-muted"
          }`}
        >
          {feito ? "✓" : "•"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">
            {titulo} <span className="sr-only">{feito ? "(pronto)" : "(por fazer)"}</span>
          </p>
          {children}
        </div>
      </div>
    </li>
  );
}

function Barra({ rotulo, usado, limite }: { rotulo: string; usado: number; limite: number }) {
  const percentagem = Math.min(100, limite > 0 ? (usado / limite) * 100 : 0);
  return (
    <div>
      <div className="flex justify-between gap-2 text-sm">
        <span className="text-muted">{rotulo}</span>
        <span>
          {formatarUsd(usado)} de {formatarUsd(limite)}
        </span>
      </div>
      <div className="mt-1 h-2 overflow-hidden rounded-full bg-panel-strong">
        <div className={`h-full ${percentagem >= 90 ? "bg-amber-400" : "bg-accent"}`} style={{ width: `${percentagem}%` }} />
      </div>
    </div>
  );
}

export function PainelAssistente({ estado }: { estado: EstadoIA }) {
  const router = useRouter();
  const [aTestar, setATestar] = useState(false);
  const [resultado, setResultado] = useState<Resposta | null>(null);

  const ultimo = estado.ultimoTeste;
  const ligacaoOk = ultimo?.estado === "concluida";

  async function testar() {
    setATestar(true);
    setResultado(null);
    try {
      const r = await fetch("/api/ia/teste-ligacao", { method: "POST" });
      const corpo = (await r.json().catch(() => null)) as Resposta | null;
      setResultado(
        corpo ?? { ok: false, erro: { codigo: "resposta_invalida", mensagem: "O servidor respondeu de forma inesperada.", acao: "Tente de novo." } }
      );
      if (r.status === 401) window.location.replace("/login?seguinte=/assistente");
    } catch {
      setResultado({
        ok: false,
        erro: { codigo: "sem_rede", mensagem: "Sem ligação ao VendaFlow.", acao: "Verifique a internet e tente de novo." }
      });
    } finally {
      setATestar(false);
      router.refresh();
    }
  }

  return (
    <ol className="grid gap-4" data-testid="assistente-passos">
      <Passo feito={estado.chaveConfigurada} titulo="1. Chave da IA configurada">
        {estado.chaveConfigurada ? (
          <p className="mt-1 text-sm text-muted">A chave está guardada no servidor (nunca aparece no navegador).</p>
        ) : (
          <div data-testid="guia-chave" className="mt-2 grid gap-2 text-sm text-muted">
            <p>Falta a chave. Faça isto uma única vez (cerca de 5 minutos):</p>
            <ol className="ml-5 list-decimal space-y-1">
              <li>
                Entre em <strong className="text-foreground">console.anthropic.com</strong> e crie a conta.
              </li>
              <li>
                Em <strong className="text-foreground">Billing</strong>, adicione crédito (5 a 10 USD chegam para começar).
              </li>
              <li>
                Em <strong className="text-foreground">Limits</strong>, defina o limite mensal de <strong className="text-foreground">30 USD</strong>.
              </li>
              <li>
                Em <strong className="text-foreground">API Keys</strong>, crie uma chave e copie-a.
              </li>
              <li>
                Na Vercel: projeto vendaflow → Settings → Environment Variables → nome{" "}
                <code className="break-all text-foreground">ANTHROPIC_API_KEY</code>, cole a chave, marque &quot;Sensitive&quot; e guarde.
              </li>
              <li>Na Vercel, faça Redeploy. Depois volte a esta página.</li>
            </ol>
            <p className="text-xs">Nunca cole a chave no chat nem noutro sítio.</p>
          </div>
        )}
      </Passo>

      <Passo feito={ligacaoOk} titulo="2. Ligação testada">
        <p className="mt-1 text-sm text-muted">
          {ultimo
            ? ligacaoOk
              ? `Último teste correu bem (${ultimo.modelo ?? "modelo desconhecido"}, ${formatarUsd(ultimo.custoUsd)}).`
              : `O último teste não correu bem: ${ultimo.problema ?? "motivo desconhecido."}`
            : "Ainda não testou. O teste custa menos de 1 cêntimo de dólar."}
        </p>
        <button
          type="button"
          onClick={testar}
          disabled={aTestar || !estado.chaveConfigurada}
          className="mt-3 w-full rounded-full bg-accent px-5 py-3 text-sm font-semibold text-background hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          {aTestar ? "A testar…" : "Testar ligação"}
        </button>
        {!estado.chaveConfigurada && <p className="mt-2 text-xs text-muted">Disponível depois do passo 1.</p>}
        {resultado && (
          <div
            role={resultado.ok ? "status" : "alert"}
            data-testid="resultado-teste"
            className={`mt-3 rounded-2xl border p-4 text-sm ${
              resultado.ok ? "border-accent/40 bg-accent/10 text-foreground" : "border-red-500/40 bg-red-500/10 text-red-300"
            }`}
          >
            {resultado.ok ? (
              <p>
                ✓ Ligação a funcionar. Resposta: “{resultado.resposta}”. Custo: {formatarUsd(resultado.custoUsd)}.
              </p>
            ) : (
              <>
                <p className="font-semibold">{resultado.erro.mensagem}</p>
                {resultado.erro.acao && <p className="mt-1">{resultado.erro.acao}</p>}
              </>
            )}
          </div>
        )}
      </Passo>

      <Passo feito titulo="3. Limites de gasto ativos">
        <div className="mt-3 grid gap-3">
          <Barra rotulo="Hoje" usado={estado.gastoDiaUsd} limite={estado.limites.porDia} />
          <Barra rotulo="Este mês" usado={estado.gastoMesUsd} limite={estado.limites.porMes} />
          <p className="text-xs text-muted">
            Cada pedido à IA pode custar no máximo {formatarUsd(estado.limites.porExecucao)}. Ao chegar a um limite, o VendaFlow
            para sozinho e avisa; nada é gasto a mais.
          </p>
        </div>
      </Passo>
    </ol>
  );
}
