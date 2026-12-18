import type { Metadata } from "next";
import { DetalheDoAtendimento } from "../detalhe";

export const metadata: Metadata = { title: "Replay de atendimento" };

export default async function ReplayDetalhePage({ params }: PageProps<"/replay/[ref]">) {
  const { ref } = await params;
  return <DetalheDoAtendimento atendimentoRef={ref} />;
}
