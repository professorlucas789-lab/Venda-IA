import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Navegacao } from "@/components/sessao/navegacao";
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

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt-AO">
      <body>
        <div className="mx-auto w-full max-w-5xl px-4 sm:px-8">
          <nav className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4">
            <Link href="/" className="text-sm font-semibold uppercase tracking-[0.28em] text-accent">
              VendaFlow
            </Link>
            <Navegacao />
          </nav>
          <main className="py-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
