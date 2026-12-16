"use client";

import Button from "@mui/material/Button";
import { useRouter } from "next/navigation";
import { removerToken } from "../login/acesso";

export function BotaoSair() {
  const router = useRouter();

  function encerrar() {
    removerToken();
    router.replace("/login");
  }

  return (
    <Button variant="outlined" onClick={encerrar}>
      Sair
    </Button>
  );
}
