import type { ReactNode } from "react";
import { SessaoGestor } from "../../sessao-gestor";

export default function WhatsAppLayout({ children }: { children: ReactNode }) {
  return <SessaoGestor>{children}</SessaoGestor>;
}
