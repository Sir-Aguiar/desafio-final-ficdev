import type { Metadata } from "next";
import { ListaServicos } from "./lista";

export const metadata: Metadata = {
  title: "Consultar serviços",
};

export default function ConsultaServicosPage() {
  return <ListaServicos />;
}
