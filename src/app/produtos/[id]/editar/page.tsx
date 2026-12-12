import type { Metadata } from "next";
import { EditarProduto } from "@/components/produtos/editar-produto";

export const metadata: Metadata = { title: "Editar produto · VendaFlow" };

export default async function PaginaEditarProduto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      <header className="pb-6">
        <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Editar produto</h1>
      </header>
      <EditarProduto id={decodeURIComponent(id)} />
    </>
  );
}
