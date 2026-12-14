import type { Metadata } from "next";
import { RegistrosDeAuditoria } from "./registros";

export const metadata: Metadata = {
  title: "Auditoria",
};

export default function AuditoriaPage() {
  return <RegistrosDeAuditoria />;
}
