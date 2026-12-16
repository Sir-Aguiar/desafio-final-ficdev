import type { Metadata } from "next";
import { Suspense } from "react";
import { FichaServico } from "./ficha";

export const metadata: Metadata = {
  title: "Serviço",
};

export default function PaginaServico() {
  return (
    <Suspense fallback={<p role="status">Carregando serviço…</p>}>
      <FichaServico />
    </Suspense>
  );
}
