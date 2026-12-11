import type { Metadata } from "next";
import { FormularioDocumento } from "./formulario";

export const metadata: Metadata = {
  title: "Incluir documento",
};

export default function AcervoPage() {
  return <FormularioDocumento />;
}
