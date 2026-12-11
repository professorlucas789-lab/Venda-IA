import { StockRuptureModule } from "@/components/aljucy-stock/stock-rupture-module";

export default function AljucyStockPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-7xl px-6 py-8 sm:px-10 lg:px-12">
      <header className="border-b border-border pb-8">
        <p className="text-sm font-semibold uppercase tracking-[0.28em] text-accent">Aljucy Stock</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-0.05em] sm:text-5xl">
          Controlo de rupturas, cash diário e pedidos por crédito
        </h1>
        <p className="mt-4 max-w-2xl text-muted">
          Interface funcional em memória local para registar faltas, controlar o teto cash diário e separar pedidos para fornecedores de crédito.
        </p>
      </header>

      <section className="py-8">
        <StockRuptureModule />
      </section>
    </main>
  );
}
