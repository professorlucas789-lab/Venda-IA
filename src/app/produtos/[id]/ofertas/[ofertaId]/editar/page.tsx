import type { Metadata } from "next";
import { EditarOferta } from "@/components/ofertas/paginas-oferta";

export const metadata: Metadata = { title: "Editar oferta · VendaFlow" };

export default async function PaginaEditarOferta({ params }: { params: Promise<{ id: string; ofertaId: string }> }) {
  const { id, ofertaId } = await params;
  return <EditarOferta produtoId={decodeURIComponent(id)} ofertaId={decodeURIComponent(ofertaId)} />;
}
