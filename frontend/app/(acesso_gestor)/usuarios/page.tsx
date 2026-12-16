import type { Metadata } from "next";
import { ListaDeUsuarios } from "./lista";

export const metadata: Metadata = { title: "Usuários | Saúde Integrada MT" };

export default function UsuariosPage() {
  return <ListaDeUsuarios />;
}
