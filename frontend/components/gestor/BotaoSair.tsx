"use client";

import { removerToken } from "@/app/(acesso_gestor)/login/acesso";

export function BotaoSair() {
  function encerrar() {
    removerToken();
    window.location.replace(new URL("/login", window.location.origin).href);
  }

  return (
    <button
      type="button"
      onClick={encerrar}
      className="ml-auto inline-flex min-h-9 shrink-0 items-center rounded-control border border-white px-4 text-[15px] font-medium text-white hover:bg-white/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      Sair
    </button>
  );
}
