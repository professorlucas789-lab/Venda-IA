import { ButtonLink } from "@/components/ui/button-link";
import { appModules, launchChecklist } from "@/lib/constants";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-6 py-8 sm:px-10 lg:px-12">
      <nav className="flex items-center justify-between border-b border-border pb-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.28em] text-accent">VendaFlow</p>
          <p className="mt-1 text-sm text-muted">Base MVP</p>
        </div>
        <ButtonLink href="/aljucy-stock" variant="secondary">
          Abrir Aljucy Stock
        </ButtonLink>
      </nav>

      <section className="grid flex-1 items-center gap-12 py-16 lg:grid-cols-[1.05fr_0.95fr]">
        <div>
          <p className="mb-5 inline-flex rounded-full border border-border bg-panel px-4 py-2 text-sm text-muted">
            Pesquisa de produto → oferta → criativo → campanha
          </p>
          <h1 className="max-w-3xl text-5xl font-semibold tracking-[-0.06em] text-foreground sm:text-6xl lg:text-7xl">
            Estruture produtos vencedores antes de gastar em tráfego.
          </h1>
          <p className="mt-6 max-w-2xl text-lg leading-8 text-muted">
            Fundação técnica para transformar ideias de afiliado em análises, ofertas, copies e planos de campanha com foco em Meta Ads e WhatsApp.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <ButtonLink href="/aljucy-stock">Abrir módulo real</ButtonLink>
            <ButtonLink href="#checklist" variant="ghost">
              Próximos passos
            </ButtonLink>
          </div>
        </div>

        <div className="rounded-[2rem] border border-border bg-panel/80 p-5 shadow-2xl shadow-black/30 backdrop-blur">
          <div className="rounded-[1.5rem] border border-border bg-panel-strong p-6">
            <p className="text-sm font-medium text-accent">Módulos planejados</p>
            <div className="mt-6 grid gap-4">
              {appModules.map((module) => (
                <article key={module.title} className="rounded-2xl border border-border bg-background/60 p-4">
                  <div className="flex items-start justify-between gap-4">
                    <h2 className="font-semibold">{module.title}</h2>
                    <span className="rounded-full bg-accent/10 px-3 py-1 text-xs font-medium text-accent">
                      {module.status}
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-6 text-muted">{module.description}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="checklist" className="border-t border-border py-10">
        <h2 className="text-2xl font-semibold tracking-[-0.03em]">Checklist da próxima etapa</h2>
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          {launchChecklist.map((item) => (
            <div key={item} className="rounded-2xl border border-border bg-panel px-5 py-4 text-sm text-muted">
              {item}
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
