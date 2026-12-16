"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, type ReactNode, useEffect, useState } from "react";
import {
  confirmarSessao,
  expiraEm,
  lerToken,
  removerToken,
} from "./login/acesso";

function CarregandoSessao() {
  return (
    <p className="p-6" role="status">
      Verificando sessão…
    </p>
  );
}

export function SessaoGestor({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CarregandoSessao />}>
      <SessaoPorPagina>{children}</SessaoPorPagina>
    </Suspense>
  );
}

function SessaoPorPagina({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return <ValidarSessao key={pathname}>{children}</ValidarSessao>;
}

function ValidarSessao({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [estado, setEstado] = useState<"carregando" | "valida" | "falha">(
    "carregando",
  );
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let requisicao: AbortController | undefined;
    let timer: number | undefined;

    function invalidar(token: string) {
      if (lerToken() !== token) return;
      requisicao?.abort();
      removerToken();
      setEstado("carregando");
      router.replace("/login?sessao=invalida");
    }

    function acompanharExpiracao(token: string, expiracao: number) {
      const restante = expiracao - Date.now();
      if (restante <= 0) {
        invalidar(token);
        return;
      }
      timer = window.setTimeout(
        () => acompanharExpiracao(token, expiracao),
        Math.min(restante, 2_147_483_647),
      );
    }

    async function validar() {
      requisicao?.abort();
      const atual = new AbortController();
      requisicao = atual;

      try {
        const token = lerToken();
        if (!token) {
          setEstado("carregando");
          router.replace("/login");
          return;
        }

        const valida = await confirmarSessao(token, atual.signal);
        if (atual.signal.aborted) return;
        if (!valida) {
          invalidar(token);
          return;
        }

        const expiracao = expiraEm(token);
        window.clearTimeout(timer);
        if (expiracao > Date.now()) setEstado("valida");
        acompanharExpiracao(token, expiracao);
      } catch {
        if (!atual.signal.aborted) setEstado("falha");
      }
    }

    function aoVoltar() {
      if (document.visibilityState === "visible") void validar();
    }

    function aoRestaurar(event: PageTransitionEvent) {
      if (event.persisted) void validar();
    }

    void validar();
    document.addEventListener("visibilitychange", aoVoltar);
    window.addEventListener("pageshow", aoRestaurar);
    return () => {
      requisicao?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", aoVoltar);
      window.removeEventListener("pageshow", aoRestaurar);
    };
  }, [router, tentativa]);

  if (estado === "valida") return children;
  if (estado === "carregando") return <CarregandoSessao />;
  return (
    <Alert
      severity="error"
      action={
        <Button
          color="inherit"
          onClick={() => {
            setEstado("carregando");
            setTentativa((valor) => valor + 1);
          }}
        >
          Tentar de novo
        </Button>
      }
    >
      Não foi possível verificar a sessão.
    </Alert>
  );
}
