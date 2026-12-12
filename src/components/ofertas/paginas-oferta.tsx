"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { ultimoWhatsapp } from "@/lib/oferta";
import { useProdutos } from "@/lib/use-produtos";
import { EstadoArmazenamentoAviso } from "@/components/ui/estado-armazenamento";
import { FichaOferta } from "@/components/ofertas/ficha-oferta";
import { FormularioOferta } from "@/components/ofertas/formulario-oferta";
import type { Oferta, Produto } from "@/types";

function NaoEncontrado({ mensagem, href, rotulo }: { mensagem: string; href: string; rotulo: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-border p-10 text-center">
      <p className="font-semibold">{mensagem}</p>
      <p className="mt-2 text-sm text-muted">Pode ter sido apagado noutro dispositivo.</p>
      <Link href={href} className="mt-4 inline-block text-sm font-semibold text-accent">
        {rotulo}
      </Link>
    </div>
  );
}

/** Carrega o produto (e, se pedido, a oferta) e trata os estados de carregamento e de "não encontrado". */
function ComDados({
  produtoId,
  ofertaId,
  children
}: {
  produtoId: string;
  ofertaId?: string;
  children: (dados: { produto: Produto; oferta?: Oferta; ofertas: Oferta[] }) => ReactNode;
}) {
  const armazenamento = useProdutos();
  if (armazenamento.estado !== "pronto") return <EstadoArmazenamentoAviso estado={armazenamento} />;

  const produto = armazenamento.produtos.find((p) => p.id === produtoId);
  if (!produto) return <NaoEncontrado mensagem="Produto não encontrado." href="/produtos" rotulo="Voltar à lista" />;

  const ofertas = armazenamento.ofertas.filter((o) => o.produtoId === produto.id);
  if (ofertaId === undefined) return <>{children({ produto, ofertas })}</>;

  const oferta = ofertas.find((o) => o.id === ofertaId);
  if (!oferta) {
    return (
      <NaoEncontrado
        mensagem="Oferta não encontrada."
        href={`/produtos/${encodeURIComponent(produto.id)}`}
        rotulo="Voltar ao produto"
      />
    );
  }
  return <>{children({ produto, oferta, ofertas })}</>;
}

export function NovaOferta({ produtoId }: { produtoId: string }) {
  const armazenamento = useProdutos();
  // O número sugerido vem da oferta mais recente de QUALQUER produto (normalmente é o mesmo WhatsApp).
  const sugerido = armazenamento.estado === "pronto" ? ultimoWhatsapp(armazenamento.ofertas) : undefined;
  return (
    <ComDados produtoId={produtoId}>
      {({ produto }) => (
        <>
          <header className="pb-6">
            <p className="text-sm text-muted">{produto.nome}</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Nova oferta</h1>
            <p className="mt-2 text-sm text-muted">Campos com * são obrigatórios.</p>
          </header>
          <FormularioOferta produto={produto} whatsappSugerido={sugerido} />
        </>
      )}
    </ComDados>
  );
}

export function VerOferta({ produtoId, ofertaId }: { produtoId: string; ofertaId: string }) {
  return (
    <ComDados produtoId={produtoId} ofertaId={ofertaId}>
      {({ produto, oferta }) => <FichaOferta produto={produto} oferta={oferta as Oferta} />}
    </ComDados>
  );
}

export function EditarOferta({ produtoId, ofertaId }: { produtoId: string; ofertaId: string }) {
  return (
    <ComDados produtoId={produtoId} ofertaId={ofertaId}>
      {({ produto, oferta }) => (
        <>
          <header className="pb-6">
            <p className="text-sm text-muted">{produto.nome}</p>
            <h1 className="text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">Editar oferta</h1>
          </header>
          {/* key: se a oferta mudar noutro separador, o formulário recomeça com os dados novos. */}
          <FormularioOferta key={(oferta as Oferta).atualizadoEm} produto={produto} oferta={oferta} />
        </>
      )}
    </ComDados>
  );
}
