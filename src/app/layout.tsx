import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "VendaFlow",
  description: "Decida que produtos testar em tráfego pago e quanto pode pagar por venda."
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1
};

type RootLayoutProps = {
  children: React.ReactNode;
};

const ligacoes = [
  { href: "/", rotulo: "Painel" },
  { href: "/produtos", rotulo: "Produtos" }
];

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-AO">
      <body>
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-8">
          <nav className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
            <Link href="/" className="text-sm font-semibold uppercase tracking-[0.28em] text-accent">
              VendaFlow
            </Link>
            <div className="flex items-center gap-1 text-sm">
              {ligacoes.map((ligacao) => (
                <Link key={ligacao.href} href={ligacao.href} className="rounded-full px-3 py-2 text-muted hover:bg-panel hover:text-foreground">
                  {ligacao.rotulo}
                </Link>
              ))}
              <Link
                href="/produtos/novo"
                className="ml-1 rounded-full bg-accent px-3 py-2 font-semibold text-background hover:bg-accent-strong"
              >
                + Novo
              </Link>
            </div>
          </nav>
          <main className="py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
