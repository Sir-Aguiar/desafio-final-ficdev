"use client";

import { useActionState } from "react";
import { sincronizar } from "./acoes";

const botao =
  "inline-flex min-h-9 items-center rounded-control bg-primary px-4 text-[15px] font-medium text-white hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:opacity-45";

export function FormularioConexao({
  habilitado,
  conectado,
  cadastroPendente = false,
}: {
  habilitado: boolean;
  conectado: boolean;
  cadastroPendente?: boolean;
}) {
  const [resultado, acao, pendente] = useActionState(sincronizar, {});
  return (
    <form action={acao} className="flex flex-col items-start gap-3">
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
