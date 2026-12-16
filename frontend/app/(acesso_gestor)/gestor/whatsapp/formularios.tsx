"use client";

import { useState, useTransition } from "react";
import { sincronizar, type Resultado } from "./acoes";

const botao =
  "inline-flex min-h-9 items-center rounded-control bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45";

export function FormularioConexao({
  habilitado,
  conectado,
  cadastroPendente = false,
  onConcluido,
}: {
  habilitado: boolean;
  conectado: boolean;
  cadastroPendente?: boolean;
  onConcluido: () => void;
}) {
  const [resultado, setResultado] = useState<Resultado>({});
  const [pendente, iniciar] = useTransition();
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        iniciar(async () => {
          const retorno = await sincronizar();
          setResultado(retorno);
          if (!retorno.erro) onConcluido();
        });
      }}
      className="flex flex-col items-start gap-3"
    >
      {resultado.erro && (
        <p role="alert" className="text-error">
          {resultado.erro}
        </p>
      )}
      {resultado.sucesso && (
        <p role="status" className="text-success">
          {resultado.sucesso}
        </p>
      )}
      <button
        type="submit"
        className={botao}
        disabled={!habilitado || pendente}
      >
        {pendente
          ? "Sincronizando…"
          : cadastroPendente
            ? "Retomar cadastro"
            : conectado
              ? "Sincronizar rota"
              : "Conectar WhatsApp"}
      </button>
    </form>
  );
}
