import Link from "next/link";
import { formatarKz } from "@/lib/formatacao";
import { calcularEconomiaOferta } from "@/lib/oferta";
import type { Oferta, Produto } from "@/types";

export function SecaoOfertas({ produto, ofertas }: { produto: Produto; ofertas: Oferta[] }) {
  const base = `/produtos/${encodeURIComponent(produto.id)}/ofertas`;
  const ordenadas = [...ofertas].sort((a, b) => Date.parse(b.criadoEm) - Date.parse(a.criadoEm));
  return (
    <section className="grid gap-4 rounded-3xl border border-border bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Ofertas ({ofertas.length})</h2>
        <Link
          href={`${base}/nova`}
          className="inline-flex justify-center rounded-full bg-accent px-4 py-2 text-sm font-semibold text-background hover:bg-accent-strong"
        >
          + Nova oferta
        </Link>
      </div>
      {ordenadas.length === 0 ? (
        <p className="text-sm text-muted">
          Ainda sem ofertas. Crie uma para cada ângulo (dor e desejo) ou kit, e obtenha os textos do anúncio e o link do WhatsApp.
        </p>
      ) : (
        <ul className="grid gap-3">
          {ordenadas.map((oferta) => {
            const economia = calcularEconomiaOferta(produto, oferta);
            const prejuizo = economia.margem <= 0;
            return (
              <li key={oferta.id}>
                <Link
                  href={`${base}/${encodeURIComponent(oferta.id)}`}
                  className="grid gap-1 rounded-2xl border border-border bg-background p-4 hover:border-accent"
                >
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words font-semibold">{oferta.nome}</span>
                    <span className="rounded-full bg-panel-strong px-3 py-1 text-xs text-muted">
                      {oferta.angulo === "dor" ? "Dor" : "Desejo"}
                    </span>
                  </span>
                  <span className="text-sm text-muted">
                    {formatarKz(oferta.precoOferta)}
                    {produto.tipo !== "infoproduto" && oferta.quantidade > 1 ? ` · ${oferta.quantidade} unidades` : ""}
                    {" · "}
                    <span className={prejuizo ? "text-red-300" : "text-foreground"}>
                      {prejuizo ? "Prejuízo" : `CPA máx. ${formatarKz(economia.cpaMaximo)}`}
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
