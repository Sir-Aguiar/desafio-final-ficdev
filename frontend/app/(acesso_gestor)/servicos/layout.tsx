import type { ReactNode } from "react";
import { CascaServicos } from "./casca";

export default function ServicosLayout({ children }: { children: ReactNode }) {
  return <CascaServicos>{children}</CascaServicos>;
}
