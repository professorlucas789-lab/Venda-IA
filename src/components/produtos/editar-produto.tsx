"use client";

import Link from "next/link";
import { useProdutos } from "@/lib/use-produtos";
import { EstadoArmazenamentoAviso } from "@/components/ui/estado-armazenamento";
import { FormularioProduto } from "@/components/produtos/formulario-produto";

export function EditarProduto({ id }: { id: string }) {
  const armazenamento = useProdutos();
  if (armazenamento.estado !== "pronto") return <EstadoArmazenamentoAviso estado={armazenamento} />;

  const produto = armazenamento.produtos.find((p) => p.id === id);
  if (!produto) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-10 text-center">
        <p className="font-semibold">Produto não encontrado.</p>
        <Link href="/produtos" className="mt-4 inline-block text-sm font-semibold text-accent">
          Voltar à lista
        </Link>
      </div>
    );
  }

  // key: se o produto mudar noutro separador, o formulário recomeça com os dados novos.
  return <FormularioProduto key={produto.atualizadoEm} produto={produto} />;
}
