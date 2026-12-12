import type { Metadata } from "next";
import { VerOferta } from "@/components/ofertas/paginas-oferta";

export const metadata: Metadata = { title: "Oferta · VendaFlow" };

export default async function PaginaOferta({ params }: { params: Promise<{ id: string; ofertaId: string }> }) {
  const { id, ofertaId } = await params;
  return <VerOferta produtoId={decodeURIComponent(id)} ofertaId={decodeURIComponent(ofertaId)} />;
}
