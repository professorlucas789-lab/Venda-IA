import type { Metadata } from "next";
import { FichaProduto } from "@/components/produtos/ficha-produto";

export const metadata: Metadata = { title: "Produto · VendaFlow" };

export default async function PaginaProduto({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FichaProduto id={decodeURIComponent(id)} />;
}
