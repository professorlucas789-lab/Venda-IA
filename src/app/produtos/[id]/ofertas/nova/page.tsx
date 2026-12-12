import type { Metadata } from "next";
import { NovaOferta } from "@/components/ofertas/paginas-oferta";

export const metadata: Metadata = { title: "Nova oferta · VendaFlow" };

export default async function PaginaNovaOferta({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <NovaOferta produtoId={decodeURIComponent(id)} />;
}
