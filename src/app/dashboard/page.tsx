import { redirect } from "next/navigation";

/** Endereço antigo: o painel passou para a página inicial. */
export default function DashboardAntigo() {
  redirect("/");
}
