import LinearProgress from "@mui/material/LinearProgress";
import type { Metadata } from "next";
import { Suspense } from "react";
import { DetalheDaManifestacao } from "./detalhe";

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
        <DetalheDaManifestacao id={id} />
      ))}
    </Suspense>
  );
}
