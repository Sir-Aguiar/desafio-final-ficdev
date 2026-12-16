"use client";

import { useState, useTransition } from "react";
import { apagarConexao, type Resultado } from "./acoes";

export function ApagarConexao({ onConcluido }: { onConcluido: () => void }) {
  const [pendente, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado>({});

  return (
    <div className="flex flex-col items-start gap-3">
      <button
        type="button"
        disabled={pendente}
        onClick={() => {
          if (window.confirm("Apagar a conexão do WhatsApp deste portal?"))
            iniciar(async () => {
              const retorno = await apagarConexao();
              setResultado(retorno);
              if (!retorno.erro) onConcluido();
            });
        }}
        className="inline-flex min-h-9 items-center rounded-control border border-error px-4 font-medium text-error focus-visible:outline-2 focus-visible:outline-error disabled:opacity-45"
      >
        {pendente ? "Apagando…" : "Apagar conexão"}
      </button>
      {resultado.sucesso && (
        <p role="status" className="text-success">
          {resultado.sucesso}
        </p>
      )}
      {resultado.erro && (
        <p role="alert" className="text-error">
          {resultado.erro}
        </p>
      )}
    </div>
  );
}
