import type { Metadata } from "next";
import { FichaDocumento } from "./ficha";

export const metadata: Metadata = {
  title: "Documento do acervo",
};

export default function PaginaDocumento() {
  return <FichaDocumento />;
}
