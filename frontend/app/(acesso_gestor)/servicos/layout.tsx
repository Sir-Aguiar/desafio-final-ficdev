import type { ReactNode } from "react";
import { CascaServicos } from "./casca";
import { SessaoGestor } from "../sessao-gestor";

export default function ServicosLayout({ children }: { children: ReactNode }) {
  return (
    <SessaoGestor>
      <CascaServicos>{children}</CascaServicos>
    </SessaoGestor>
  );
}
