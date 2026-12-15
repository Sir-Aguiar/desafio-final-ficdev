import LinearProgress from "@mui/material/LinearProgress";
import type { Metadata } from "next";
import { Suspense } from "react";
import { RevisaoDoRelatorio } from "./revisao";

export const metadata: Metadata = {
  title: "Revisão do relatório",
};

export default function RevisaoPage({
  params,
}: PageProps<"/painel/relatorios/[id]">) {
  return (
    <Suspense
      fallback={
        <div className="w-full max-w-6xl">
          <LinearProgress aria-label="Carregando relatório" />
        </div>
      }
    >
      {params.then(({ id }) => (
        <RevisaoDoRelatorio id={id} />
      ))}
    </Suspense>
  );
}
