import type { Metadata } from "next";
import { ListaProdutos } from "@/components/produtos/lista-produtos";

export const metadata: Metadata = { title: "Produtos · VendaFlow" };

export default function PaginaProdutos() {
  return (
    <>
      <header className="pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Produtos</h1>
      </header>
      <ListaProdutos />
    </>
  );
}
