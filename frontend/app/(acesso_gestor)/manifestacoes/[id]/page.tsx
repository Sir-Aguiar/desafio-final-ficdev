import LinearProgress from "@mui/material/LinearProgress";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DetalheDoItem } from "./detalhe";

export const metadata: Metadata = {
  title: "Manifestação",
};

export default function ManifestacaoPage({
  params,
}: PageProps<"/manifestacoes/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-6xl">
          <LinearProgress aria-label="Carregando manifestação" />
        </div>
      }
    >
      {params.then(({ id }) => (
        <DetalheDoItem id={id} />
      ))}
    </Suspense>
  );
}
