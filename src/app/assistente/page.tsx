import type { Metadata } from "next";
import { PainelAssistente } from "@/components/ia/painel-assistente";
import { lerEstadoIA, type EstadoIA } from "@/lib/ia/estado";
import { clienteSupabaseServidor } from "@/lib/supabase/servidor";

export const metadata: Metadata = { title: "Assistente de IA · VendaFlow" };

// Sempre atual: lê a configuração e os gastos no momento do pedido.
export const dynamic = "force-dynamic";

export default async function PaginaAssistente() {
  let estado: EstadoIA | null = null;
  try {
    estado = await lerEstadoIA(await clienteSupabaseServidor(), new Date());
  } catch (erro) {
    console.error("[ia] página do assistente:", erro instanceof Error ? erro.message : erro);
  }

  return (
    <div className="grid gap-6">
      <header>
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-accent">Assistente de IA</p>
        <h1 className="mt-2 text-2xl font-semibold">Preparar a IA</h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Configure uma vez e confirme que está tudo pronto. A IA nunca publica nem gasta dinheiro em anúncios sem a sua
          aprovação.
        </p>
      </header>
      {estado ? (
        <PainelAssistente estado={estado} />
      ) : (
        <p role="alert" className="rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300">
          Não foi possível ler o estado da IA. Verifique a ligação à internet e recarregue a página.
        </p>
      )}
    </div>
  );
}
