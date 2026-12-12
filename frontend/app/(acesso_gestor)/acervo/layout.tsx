import type { ReactNode } from "react";
import { CascaAcervo } from "./casca";

export default function AcervoLayout({ children }: { children: ReactNode }) {
  return <CascaAcervo>{children}</CascaAcervo>;
}
