import { appModules, metricsPreview } from "@/lib/constants";
import { ButtonLink } from "@/components/ui/button-link";

export default function DashboardPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl px-6 py-8 sm:px-10 lg:px-12">
      <header className="flex flex-col gap-6 border-b border-border pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-accent">Dashboard</p>
          <h1 className="mt-4 text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
            Painel inicial do VendaFlow
          </h1>
          <p className="mt-4 max-w-2xl text-muted">
            Esta tela ainda usa dados estáticos. Serve como base visual e estrutural para receber produto, score, oferta e campanha.
          </p>
        </div>
        <ButtonLink href="/aljucy-stock" variant="secondary">
          Abrir Aljucy Stock
        </ButtonLink>
      </header>

      <section className="grid gap-4 py-8 md:grid-cols-3">
        {metricsPreview.map((metric) => (
          <article key={metric.label} className="rounded-3xl border border-border bg-panel p-6">
            <p className="text-sm text-muted">{metric.label}</p>
            <p className="mt-3 text-3xl font-semibold tracking-[-0.04em]">{metric.value}</p>
            <p className="mt-2 text-sm text-accent">{metric.note}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 pb-10 lg:grid-cols-2">
        {appModules.map((module) => (
          <article key={module.title} className="rounded-3xl border border-border bg-panel p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="text-xl font-semibold tracking-[-0.03em]">{module.title}</h2>
                <p className="mt-3 leading-7 text-muted">{module.description}</p>
              </div>
              <span className="shrink-0 rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
                {module.status}
              </span>
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
