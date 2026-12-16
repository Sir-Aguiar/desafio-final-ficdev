"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import LinearProgress from "@mui/material/LinearProgress";
import { useEffect, useRef, useState } from "react";
import { lerToken, mensagemSessaoInvalida } from "@/app/(acesso_gestor)/login/acesso";

export type PainelSuperset =
  | "simt-visao-geral"
  | "simt-solicitacoes"
  | "simt-manifestacoes"
  | "simt-orientacoes";

type RespostaToken = { token: string; id: string; dominio: string };

async function pedirToken(painel: PainelSuperset): Promise<RespostaToken> {
  const token = lerToken();
  if (!token) throw new Error(mensagemSessaoInvalida);
  const resposta = await fetch("/api/painel/token", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ painel }),
    cache: "no-store",
  });
  const corpo = (await resposta.json().catch(() => ({}))) as Partial<RespostaToken> & {
    mensagem?: string;
  };
  if (!resposta.ok || !corpo.token || !corpo.id || !corpo.dominio) {
    throw new Error(corpo.mensagem ?? "Não foi possível abrir o painel de indicadores.");
  }
  return corpo as RespostaToken;
}

/**
 * Mostra um painel do Superset dentro da página, em iframe, com token de convidado.
 * A altura acompanha o conteúdo do painel.
 */
export function PainelIncorporado({
  painel,
  titulo,
}: {
  painel: PainelSuperset;
  titulo: string;
}) {
  const montagem = useRef<HTMLDivElement>(null);
  const [altura, setAltura] = useState(720);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    let ativo = true;
    let intervalo: ReturnType<typeof setInterval> | undefined;
    let desmontar: (() => void) | undefined;

    void (async () => {
      setCarregando(true);
      setErro("");
      try {
        const inicial = await pedirToken(painel);
        const { embedDashboard } = await import("@superset-ui/embedded-sdk");
        if (!ativo || !montagem.current) return;
        let primeiro: string | null = inicial.token;
        const incorporado = await embedDashboard({
          id: inicial.id,
          supersetDomain: inicial.dominio,
          mountPoint: montagem.current,
          iframeTitle: titulo,
          fetchGuestToken: async () => {
            if (primeiro) {
              const token = primeiro;
              primeiro = null;
              return token;
            }
            return (await pedirToken(painel)).token;
          },
          dashboardUiConfig: {
            hideTitle: true,
            filters: { expanded: false },
          },
        });
        desmontar = () => incorporado.unmount();
        if (!ativo) {
          desmontar();
          return;
        }
        setCarregando(false);
        intervalo = setInterval(async () => {
          try {
            const tamanho = await incorporado.getScrollSize();
            if (tamanho.height > 0) setAltura(Math.ceil(tamanho.height));
          } catch {
            // O painel ainda está carregando; tenta de novo no próximo ciclo.
          }
        }, 1000);
      } catch (error) {
        if (!ativo) return;
        setCarregando(false);
        setErro(error instanceof Error ? error.message : "Não foi possível abrir o painel.");
      }
    })();

    return () => {
      ativo = false;
      if (intervalo) clearInterval(intervalo);
      desmontar?.();
    };
  }, [painel, titulo, pedido]);

  return (
    <section aria-label={titulo} className="flex w-full flex-col gap-2">
      {carregando ? <LinearProgress aria-label={`Carregando ${titulo}`} /> : null}
      {erro ? (
        <Alert
          severity="warning"
          action={
            <Button color="inherit" size="small" onClick={() => setPedido((atual) => atual + 1)}>
              Tentar de novo
            </Button>
          }
        >
          {erro}
        </Alert>
      ) : null}
      <div
        ref={montagem}
        style={{ height: erro ? 0 : altura }}
        className="w-full overflow-hidden rounded-control bg-paper shadow-sm [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0"
      />
    </section>
  );
}
