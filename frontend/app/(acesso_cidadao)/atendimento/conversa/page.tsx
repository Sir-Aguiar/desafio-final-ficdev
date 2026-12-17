import type { Metadata } from "next";
import ConversaWeb from "./conversa-web";

export const metadata: Metadata = { title: "Conversa | Saúde Integrada MT" };

export default function PaginaConversa() {
  return <ConversaWeb />;
}
