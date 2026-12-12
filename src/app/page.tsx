import { Painel } from "@/components/painel";

export default function PaginaInicial() {
  return (
    <>
      <header className="pb-8">
        <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Painel</h1>
        <p className="mt-2 text-muted">Que produtos merecem um teste e quanto pode pagar por venda.</p>
      </header>
      <Painel />
    </>
  );
}
