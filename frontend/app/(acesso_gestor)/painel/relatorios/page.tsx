import type { Metadata } from "next";
import { FilaDeRelatorios } from "./fila";

export const metadata: Metadata = {
  title: "Relatórios gerenciais",
};

export default function RelatoriosPage() {
  return <FilaDeRelatorios />;
}
