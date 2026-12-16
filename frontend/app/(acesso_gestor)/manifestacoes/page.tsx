import type { Metadata } from "next";
import { ListaDeItens } from "./lista";

export const metadata: Metadata = {
  title: "Pedidos e manifestações",
};

export default function ManifestacoesPage() {
  return <ListaDeItens />;
}
