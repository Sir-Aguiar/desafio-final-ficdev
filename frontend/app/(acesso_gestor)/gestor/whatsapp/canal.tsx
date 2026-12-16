"use client";

import Button from "@mui/material/Button";
import { useCallback, useEffect, useState } from "react";
import { consultarWhatsApp, type StatusWhatsApp } from "./acesso";
import { ApagarConexao } from "./apagar-conexao";
import { CadastroIntegradoMeta } from "./cadastro-meta";
import { FormularioConexao } from "./formularios";

export function Canal() {
  const [status, setStatus] = useState<StatusWhatsApp | null>(null);
  const [erro, setErro] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  const recarregar = useCallback(() => {
    setErro(false);
    setTentativa((valor) => valor + 1);
  }, []);

  useEffect(() => {
    const controle = new AbortController();
    consultarWhatsApp(controle.signal).then(
      (dados) => {
        if (!controle.signal.aborted) setStatus(dados);
      },
      () => {
        if (!controle.signal.aborted) setErro(true);
      },
    );
    return () => controle.abort();
  }, [tentativa]);

  if (erro)
    return (
      <div className="flex flex-col items-start gap-4">
        <p role="alert" className="text-error">
          Não foi possível consultar a API do WhatsApp.
        </p>
        <Button variant="outlined" onClick={recarregar}>
          Tentar de novo
        </Button>
      </div>
    );
  if (!status) return <p role="status">Consultando canal…</p>;
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-xl font-medium">Canal oficial</h2>
      {status ? (
        <>
          <dl className="grid gap-4 border-y border-black/12 py-4">
            <div>
              <dt className="text-sm text-muted">Roteamento</dt>
              <dd>
                {status.sincronizadoEm
                  ? "Rota sincronizada no Biano"
                  : "Aguardando cadastro no Biano"}
              </dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Phone Number ID</dt>
              <dd>{status.phoneNumberId ?? "Pendente"}</dd>
            </div>
            <div>
              <dt className="text-sm text-muted">Webhook</dt>
              <dd className="break-all">{status.webhook ?? "Pendente"}</dd>
            </div>
            {status.sincronizadoEm && (
              <div>
                <dt className="text-sm text-muted">Última sincronização</dt>
                <dd>
                  {new Intl.DateTimeFormat("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                    timeZone: "America/Cuiaba",
                  }).format(new Date(status.sincronizadoEm))}
                </dd>
              </div>
            )}
          </dl>
          {status.pendencias.length > 0 && (
            <p className="text-sm text-muted">
              Configure no GitHub Actions:{" "}
              <span className="break-words">
                {status.pendencias.join(", ")}
              </span>
              .
            </p>
          )}
          {status.cadastroPendente && (
            <p role="status">
              Cadastro pendente para o número da Meta {status.cadastroPendente}.
            </p>
          )}
          {status.cadastroMeta && !status.cadastroPendente && (
            <CadastroIntegradoMeta
              {...status.cadastroMeta}
              onConcluido={recarregar}
            />
          )}
          {(status.cadastroPendente ||
            (status.configuracaoManualPronta ?? !status.pendencias.length)) && (
            <FormularioConexao
              onConcluido={recarregar}
              habilitado={!status.pendencias.length}
              conectado={!!status.sincronizadoEm}
              cadastroPendente={!!status.cadastroPendente}
            />
          )}
          {(status.cadastroPendente || status.sincronizadoEm) && (
            <ApagarConexao onConcluido={recarregar} />
          )}
        </>
      ) : (
        <p role="alert" className="text-error">
          Não foi possível consultar a API do WhatsApp.
        </p>
      )}
    </div>
  );
}
