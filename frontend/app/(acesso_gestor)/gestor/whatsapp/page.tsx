import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { MenuGestor } from "@/components/gestor/MenuGestor";
import { consultarWhatsApp } from "./acesso";
import { CadastroIntegradoMeta } from "./cadastro-meta";
import { FormularioConexao } from "./formularios";

export const metadata: Metadata = { title: "WhatsApp | Saúde Integrada MT" };

async function Canal() {
  const { status: http, dados: status } = await consultarWhatsApp();
  if (http === 401) redirect("/login");
  if (http === 403)
    return (
      <p role="alert" className="text-error">
        Só gestores podem administrar o WhatsApp.
      </p>
    );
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
            <CadastroIntegradoMeta {...status.cadastroMeta} />
          )}
          {(status.cadastroPendente ||
            (status.configuracaoManualPronta ?? !status.pendencias.length)) && (
            <FormularioConexao
              habilitado={!status.pendencias.length}
              conectado={!!status.sincronizadoEm}
              cadastroPendente={!!status.cadastroPendente}
            />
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

export default function PaginaWhatsApp() {
  return (
    <div className="min-h-dvh bg-canvas">
      <MenuGestor ativo="whatsapp" />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <section
          aria-labelledby="titulo-whatsapp"
          className="flex w-full max-w-2xl flex-col gap-6"
        >
          <header className="space-y-2">
            <h1 id="titulo-whatsapp" className="text-2xl">
              WhatsApp
            </h1>
            <p className="text-muted">
              Conecte o número configurado e sincronize o encaminhamento do
              webhook pelo Biano.
            </p>
          </header>
          <div className="rounded-control bg-paper p-6 shadow-sm">
            <Suspense fallback={<p role="status">Consultando canal…</p>}>
              <Canal />
            </Suspense>
          </div>
        </section>
      </main>
    </div>
  );
}
