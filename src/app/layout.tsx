import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "VendaFlow",
  description: "MVP para pesquisa de produtos, ofertas e campanhas com foco em Meta Ads e WhatsApp."
};

type RootLayoutProps = {
  children: React.ReactNode;
};

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="pt">
      <body>{children}</body>
    </html>
  );
}
