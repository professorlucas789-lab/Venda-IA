import type { Metadata } from "next";
import { FormularioProduto } from "@/components/produtos/formulario-produto";

export const metadata: Metadata = { title: "Registar produto · VendaFlow" };

export default function PaginaNovoProduto() {
  return (
    <>
      <header className="pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Registar produto</h1>
        <p className="mt-2 text-sm text-muted">Campos com * são obrigatórios.</p>
      </header>
      <FormularioProduto />
    </>
  );
}
