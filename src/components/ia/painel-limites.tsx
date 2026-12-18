import { formatarUsd } from "@/lib/ia/custos";
import type { Gastos } from "@/lib/ia/limites";

/**
 * Limites de gasto com IA (contrato de integridade, 3.1): separa o "gasto estimado"
 * (tokens reportados + custo assumido de pedidos por confirmar) do "reservado agora"
 * (pedidos em curso). A barra mostra a soma, que é o que conta para o limite.
 * Os valores vêm de `gastosAtuais` (limites.ts); este componente não faz contas de limites.
 * A palavra "faturado" não aparece: o valor faturado só se conhece na consola da Anthropic.
 */
function Barra({ rotulo, gasto, reservado, limite, testid }: { rotulo: string; gasto: number; reservado: number; limite: number; testid: string }) {
  const total = gasto + reservado;
  const pct = (valor: number) => (limite > 0 ? (valor / limite) * 100 : 0);
  const pGasto = Math.min(100, pct(gasto));
  const pReservado = Math.min(100 - pGasto, pct(reservado));
  const alerta = pct(total) >= 90;
  return (
    <div data-testid={testid}>
      <div className="flex flex-wrap justify-between gap-x-2 text-sm">
        <span className="text-muted">{rotulo}</span>
        <span>
          {formatarUsd(total)} de {formatarUsd(limite)}
        </span>
      </div>
      <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-panel-strong" aria-hidden>
        <div className={`h-full ${alerta ? "bg-amber-400" : "bg-accent"}`} style={{ width: `${pGasto}%` }} />
        <div className="h-full bg-accent/40" style={{ width: `${pReservado}%` }} />
      </div>
      <p className="mt-1 text-xs text-muted">
        Gasto estimado: <span data-testid={`${testid}-gasto`}>{formatarUsd(gasto)}</span> · Reservado agora:{" "}
        <span data-testid={`${testid}-reservado`}>{formatarUsd(reservado)}</span>
      </p>
    </div>
  );
}

export function PainelLimites({
  gastos,
  limites,
  ambito,
  meuGastoMesUsd
}: {
  gastos: Gastos;
  limites: { porExecucao: number; porDia: number; porMes: number };
  ambito: "global" | "utilizador";
  meuGastoMesUsd: number;
}) {
  return (
    <div className="mt-3 grid gap-3" data-testid="painel-limites">
      <Barra rotulo="Hoje" gasto={gastos.gastoDiaUsd} reservado={gastos.reservadoDiaUsd} limite={limites.porDia} testid="limite-dia" />
      <Barra rotulo="Este mês" gasto={gastos.gastoMesUsd} reservado={gastos.reservadoMesUsd} limite={limites.porMes} testid="limite-mes" />
      <p className="text-xs text-muted">
        {ambito === "global"
          ? `Os limites somam todas as execuções do VendaFlow. O seu gasto estimado este mês: ${formatarUsd(meuGastoMesUsd)}.`
          : "Mostra só as suas execuções: o gasto global não está disponível neste ambiente."}
      </p>
      <p className="text-xs text-muted">
        &quot;Gasto estimado&quot; é calculado pelos tokens que a IA reportou (ou pelo valor reservado, quando o resultado ficou por
        confirmar). &quot;Reservado agora&quot; é o máximo que os pedidos em curso podem custar. O valor cobrado só se confirma na
        consola da Anthropic.
      </p>
      <p className="text-xs text-muted">
        Cada pedido à IA pode custar no máximo {formatarUsd(limites.porExecucao)}. Ao chegar a um limite, o VendaFlow para sozinho e
        avisa; nada é gasto a mais.
      </p>
    </div>
  );
}
