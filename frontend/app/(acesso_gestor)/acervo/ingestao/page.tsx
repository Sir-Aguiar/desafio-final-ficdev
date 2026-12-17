import type { Metadata } from "next";
import { ListaIngestao } from "./lista";

export const metadata: Metadata = {
  title: "Ingestão do acervo",
};

export default function IngestaoPage() {
  return <ListaIngestao />;
}
