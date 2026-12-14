import type { Metadata } from "next";
import { ListaDeManifestacoes } from "./lista";

export const metadata: Metadata = {
  title: "Manifestações",
};

export default function ManifestacoesPage() {
  return <ListaDeManifestacoes />;
}
