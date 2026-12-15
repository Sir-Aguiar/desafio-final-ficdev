import { redirect } from "next/navigation";

// Até o dashboard existir, o Painel abre nos relatórios.
export default function PainelPage() {
  redirect("/painel/relatorios");
}
