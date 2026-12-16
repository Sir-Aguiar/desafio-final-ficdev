import type { ReactNode } from "react";
import { SessaoGestor } from "../sessao-gestor";
import { CascaAcervo } from "./casca";

export default function AcervoLayout({ children }: { children: ReactNode }) {
  return (
    <SessaoGestor>
      <CascaAcervo>{children}</CascaAcervo>
    </SessaoGestor>
  );
}
