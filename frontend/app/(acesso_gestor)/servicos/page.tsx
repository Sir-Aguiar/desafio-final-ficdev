import type { Metadata } from "next";
import { FormularioServico } from "./formulario";

export const metadata: Metadata = {
  title: "Cadastrar serviço",
};

export default function ServicosPage() {
  return <FormularioServico />;
}
