import type { Metadata } from "next";
import { ListaDocumentos } from "./lista";

export const metadata: Metadata = {
  title: "Consultar acervo",
};

export default function ConsultaAcervoPage() {
  return <ListaDocumentos />;
}
