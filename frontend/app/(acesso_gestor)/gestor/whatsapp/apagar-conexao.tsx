"use client";

import { useState, useTransition } from "react";
import { apagarConexao, type Resultado } from "./acoes";

export function ApagarConexao() {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado>({});

  return (
    <div className="flex flex-col items-start gap-3">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (window.confirm("Apagar a conexão do WhatsApp deste portal?"))
            iniciar(async () => setResultado(await apagarConexao()));
        }}
        className="inline-flex min-h-9 items-center rounded-control border border-error px-4 font-medium text-error focus-visible:outline-2 focus-visible:outline-error disabled:opacity-45"
      >
        {pendente ? "Apagando…" : "Apagar conexão"}
      </button>
      {resultado.erro && (
        <p role="alert" className="text-error">
          {resultado.erro}
        </p>
      )}
    </div>
  );
}
