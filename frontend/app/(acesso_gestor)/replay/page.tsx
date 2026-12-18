import type { Metadata } from "next";
import { ListaDeAtendimentos } from "./lista";

export const metadata: Metadata = { title: "Replay de atendimento" };

export default function ReplayPage() {
  return <ListaDeAtendimentos />;
}
