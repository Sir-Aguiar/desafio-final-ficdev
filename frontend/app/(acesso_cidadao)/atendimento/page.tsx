import type { Metadata } from "next";
import Atendimento from "./chat";

export const metadata: Metadata = { title: "Atendimento | Saúde Integrada MT" };

export default function PaginaAtendimento() {
  return <Atendimento />;
}
