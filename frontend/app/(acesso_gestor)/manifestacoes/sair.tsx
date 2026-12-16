"use client";

import Button from "@mui/material/Button";
import { useRouter } from "next/navigation";
import { sair } from "./acesso";

export function BotaoSair() {
  const router = useRouter();

  async function encerrar() {
    await sair().catch(() => undefined);
    router.replace("/login");
  }

  return (
    <Button variant="outlined" onClick={encerrar}>
      Sair
    </Button>
  );
}
