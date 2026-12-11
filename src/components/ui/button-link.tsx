import Link from "next/link";
import type { ReactNode } from "react";

type ButtonLinkProps = {
  href: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
};

const variants: Record<NonNullable<ButtonLinkProps["variant"]>, string> = {
  primary: "bg-accent px-5 py-3 text-background hover:bg-accent-strong",
  secondary: "border border-border bg-panel px-4 py-2 text-foreground hover:bg-panel-strong",
  ghost: "border border-border px-5 py-3 text-foreground hover:bg-panel"
};

export function ButtonLink({ href, children, variant = "primary" }: ButtonLinkProps) {
  return (
    <Link
      href={href}
      className={`inline-flex items-center justify-center rounded-full text-sm font-semibold transition ${variants[variant]}`}
    >
      {children}
    </Link>
  );
}
