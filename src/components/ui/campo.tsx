import type { ReactNode } from "react";

export const estiloCampo =
  "mt-2 w-full min-w-0 rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none focus:border-accent aria-[invalid=true]:border-red-500";

export function Campo({
  nome,
  rotulo,
  erro,
  ajuda,
  children
}: {
  nome: string;
  rotulo: string;
  erro?: string;
  ajuda?: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={nome} className="text-sm font-medium">
        {rotulo}
      </label>
      {children}
      {ajuda && !erro && <p className="mt-1 text-xs text-muted">{ajuda}</p>}
      {erro && (
        <p id={`${nome}-erro`} className="mt-1 text-xs text-red-300">
          {erro}
        </p>
      )}
    </div>
  );
}
