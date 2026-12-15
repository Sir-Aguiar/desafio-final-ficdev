import type { Metadata } from "next";
import { FichaServico } from "./ficha";

export const metadata: Metadata = {
  title: "Serviço",
};

export default function PaginaServico() {
  return <FichaServico />;
}
