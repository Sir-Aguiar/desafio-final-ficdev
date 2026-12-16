import type { Metadata } from "next";
import { Suspense } from "react";
import { FichaDocumento } from "./ficha";

export const metadata: Metadata = {
  title: "Documento do acervo",
};

export default function PaginaDocumento() {
  return (
    <Suspense fallback={<p role="status">Carregando documento…</p>}>
      <FichaDocumento />
    </Suspense>
  );
}
