"use client";

import Script from "next/script";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { finalizarCadastroMeta, type Resultado } from "./acoes";

type Sdk = {
  init: (options: { appId: string; version: string }) => void;
  login: (
    callback: (
      response: { authResponse?: { code?: string } } | undefined,
    ) => void,
    options: {
      config_id: string;
      response_type: "code";
      override_default_response_type: true;
      extras: {
        setup: Record<string, never>;
        featureType?: "whatsapp_business_app_onboarding";
        sessionInfoVersion?: "3";
      };
    },
  ) => void;
};

type DadosMeta = {
  phoneNumberId: string;
  wabaId: string;
  coexistente: boolean;
};
type Tentativa = {
  codigo?: string;
  dados?: DadosMeta;
  enviando?: boolean;
  timer: ReturnType<typeof setTimeout>;
};

const eventoMeta = z.object({
  type: z.literal("WA_EMBEDDED_SIGNUP"),
  event: z.string(),
  data: z
    .object({
      phone_number_id: z
        .string()
        .regex(/^\d{5,32}$/)
        .optional(),
      waba_id: z
        .string()
        .regex(/^\d{5,32}$/)
        .optional(),
    })
    .optional(),
});

function sdk() {
  return (window as Window & { FB?: Sdk }).FB;
}

export function CadastroIntegradoMeta({
  appId,
  configId,
  versao,
  onConcluido,
}: {
  appId: string;
  configId: string;
  versao: string;
  onConcluido: () => void;
}) {
  const tentativa = useRef<Tentativa | null>(null);
  const [pronto, setPronto] = useState(false);
  const [pendente, setPendente] = useState(false);
  const [resultado, setResultado] = useState<Resultado>({});

  const encerrar = useCallback((resultadoAtual: Resultado) => {
    if (tentativa.current) clearTimeout(tentativa.current.timer);
    tentativa.current = null;
    setPendente(false);
    setResultado(resultadoAtual);
  }, []);

  const continuar = useCallback(
    (atual: Tentativa) => {
      if (atual.enviando) return;
      clearTimeout(atual.timer);
      if (!atual.codigo || !atual.dados) {
        atual.timer = setTimeout(() => {
          if (tentativa.current === atual)
            encerrar({
              erro: "A Meta não enviou todos os dados. Abra o cadastro novamente e clique em Concluir.",
            });
        }, 15_000);
        return;
      }
      atual.enviando = true;
      void finalizarCadastroMeta({ code: atual.codigo, ...atual.dados })
        .then((retorno) => {
          if (tentativa.current === atual) {
            encerrar(retorno);
            if (!retorno.erro) onConcluido();
          }
        })
        .catch(() => {
          if (tentativa.current === atual)
            encerrar({ erro: "Consulte o estado do canal e tente novamente." });
        });
    },
    [encerrar, onConcluido],
  );

  useEffect(() => {
    function receber(event: MessageEvent) {
      const atual = tentativa.current;
      if (
        !atual ||
        atual.enviando ||
        !/^https:\/\/(?:[a-z0-9-]+\.)*facebook\.com$/i.test(event.origin)
      )
        return;
      let dados: unknown = event.data;
      if (typeof dados === "string") {
        try {
          dados = JSON.parse(dados);
        } catch {
          return;
        }
      }
      const retorno = eventoMeta.safeParse(dados);
      if (!retorno.success) return;
      const { event: tipo, data } = retorno.data;
      if (tipo === "CANCEL" || tipo === "ERROR") {
        encerrar({
          erro:
            tipo === "CANCEL"
              ? "Cadastro cancelado."
              : "A Meta retornou um erro. Abra o cadastro novamente.",
        });
        return;
      }
      if (
        tipo !== "FINISH" &&
        tipo !== "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"
      )
        return;
      if (!data?.phone_number_id || !data.waba_id) return;
      atual.dados = {
        phoneNumberId: data.phone_number_id,
        wabaId: data.waba_id,
        coexistente: tipo === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING",
      };
      continuar(atual);
    }

    window.addEventListener("message", receber);
    return () => {
      window.removeEventListener("message", receber);
      if (tentativa.current) clearTimeout(tentativa.current.timer);
      tentativa.current = null;
    };
  }, [continuar, encerrar]);

  function abrir(coexistencia: boolean) {
    const meta = sdk();
    if (!window.isSecureContext) {
      setResultado({
        erro: "Abra o painel pelo endereço HTTPS autorizado na Meta.",
      });
      return;
    }
    if (!meta || tentativa.current) return;
    setResultado({});
    setPendente(true);
    const atual: Tentativa = {
      timer: setTimeout(() => {
        if (tentativa.current === atual)
          encerrar({
            erro: "O tempo do cadastro acabou. Abra o popup novamente.",
          });
      }, 300_000),
    };
    tentativa.current = atual;
    try {
      meta.login(
        (resposta) => {
          if (tentativa.current !== atual || atual.enviando) return;
          if (!resposta?.authResponse?.code) {
            encerrar({
              erro: "A Meta não concluiu a autorização. Abra o cadastro novamente.",
            });
            return;
          }
          atual.codigo = resposta.authResponse.code;
          continuar(atual);
        },
        {
          config_id: configId,
          response_type: "code",
          override_default_response_type: true,
          extras: coexistencia
            ? {
                setup: {},
                featureType: "whatsapp_business_app_onboarding",
                sessionInfoVersion: "3",
              }
            : { setup: {} },
        },
      );
    } catch {
      encerrar({ erro: "Não foi possível abrir o popup da Meta." });
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <Script
        src="https://connect.facebook.net/pt_BR/sdk.js"
        crossOrigin="anonymous"
        onReady={() => {
          const meta = sdk();
          if (meta) {
            meta.init({ appId, version: versao });
            setPronto(true);
          } else setResultado({ erro: "O SDK da Meta está indisponível." });
        }}
        onError={() =>
          setResultado({ erro: "Não foi possível carregar o SDK da Meta." })
        }
      />
      <button
        type="button"
        disabled={!pronto || pendente}
        onClick={() => abrir(false)}
        className="inline-flex min-h-9 items-center rounded-control bg-primary px-4 font-medium text-white hover:bg-primary-dark focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-45"
      >
        {pendente ? "Aguardando conexão…" : "Conectar com a Meta"}
      </button>
      <button
        type="button"
        disabled={!pronto || pendente}
        onClick={() => abrir(true)}
        className="inline-flex min-h-9 items-center rounded-control border border-primary px-4 font-medium text-primary hover:bg-primary/10 focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-45"
      >
        Conectar número que já uso
      </button>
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
    </div>
  );
}
