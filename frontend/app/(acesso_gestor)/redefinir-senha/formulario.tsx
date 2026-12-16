"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import { mensagemDaFalha, removerToken } from "../login/acesso";
import { RecuperarSenhaModal } from "../login/modal/recuperar-senha";
import { FalhaRedefinicao, redefinirSenha } from "./acesso";
import {
  redefinirSenhaSchema,
  type RedefinirSenhaForm,
} from "./schemas/redefinir-senha";

function acompanharFragmento(atualizar: () => void) {
  window.addEventListener("hashchange", atualizar);
  window.addEventListener("popstate", atualizar);
  return () => {
    window.removeEventListener("hashchange", atualizar);
    window.removeEventListener("popstate", atualizar);
  };
}
const lerFragmento = () =>
  new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
const fragmentoNoServidor = () => null;

export function FormularioRedefinirSenha() {
  const token = useSyncExternalStore(
    acompanharFragmento,
    lerFragmento,
    fragmentoNoServidor,
  );
  const [sucesso, setSucesso] = useState(false);
  const [tokenInvalido, setTokenInvalido] = useState<string | null>(null);
  const [recuperarAberto, setRecuperarAberto] = useState(false);
  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RedefinirSenhaForm>({
    resolver: zodResolver(redefinirSenhaSchema),
    defaultValues: { senha: "", confirmacaoSenha: "" },
    reValidateMode: "onChange",
  });

  async function confirmar(dados: RedefinirSenhaForm) {
    if (!token) return;
    clearErrors("root");
    try {
      await redefinirSenha(token, dados);
      removerToken();
      reset();
      window.history.replaceState(null, "", window.location.pathname);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
      setSucesso(true);
    } catch (erro) {
      if (erro instanceof FalhaRedefinicao && erro.linkInvalido)
        setTokenInvalido(token);
      else setError("root", { message: mensagemDaFalha(erro).message });
    }
  }

  if (token === null) return <p role="status">Carregando formulário…</p>;
  const concluido = sucesso && token === "";
  const invalido = tokenInvalido === token || !/^[a-f0-9]{64}$/.test(token);

  return (
    <section className="flex w-full max-w-[440px] flex-col gap-6 rounded-control bg-paper p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl leading-7 sm:text-2xl sm:leading-8">
          Redefinir senha
        </h1>
        {!concluido && !invalido ? (
          <p className="text-xs leading-4 text-muted">
            Use pelo menos 8 caracteres. Espaços no início e no fim são
            desconsiderados.
          </p>
        ) : null}
      </header>
      {concluido ? (
        <>
          <Alert severity="success">
            Senha redefinida. Suas sessões foram encerradas. Entre novamente.
          </Alert>
          <Button component={Link} href="/login" variant="contained">
            Ir para o login
          </Button>
        </>
      ) : invalido ? (
        <>
          <Alert severity="error">
            Link inválido ou expirado. Solicite uma nova recuperação.
          </Alert>
          <Button variant="contained" onClick={() => setRecuperarAberto(true)}>
            Solicitar novo link
          </Button>
          <Button component={Link} href="/login">
            Voltar ao login
          </Button>
        </>
      ) : (
        <form onSubmit={handleSubmit(confirmar)} noValidate>
          <fieldset
            className="flex min-w-0 flex-col gap-4"
            disabled={isSubmitting}
          >
            {errors.root?.message ? (
              <Alert severity="error">{errors.root.message}</Alert>
            ) : null}
            <RHFTextField
              control={control}
              name="senha"
              label="Nova senha"
              type="password"
              autoComplete="new-password"
              errors={errors}
            />
            <RHFTextField
              control={control}
              name="confirmacaoSenha"
              label="Confirmar nova senha"
              type="password"
              autoComplete="new-password"
              errors={errors}
            />
            <Button type="submit" variant="contained" loading={isSubmitting}>
              Redefinir senha
            </Button>
            <Button component={Link} href="/login" disabled={isSubmitting}>
              Voltar ao login
            </Button>
          </fieldset>
        </form>
      )}
      <RecuperarSenhaModal
        open={recuperarAberto}
        email=""
        onClose={() => setRecuperarAberto(false)}
      />
    </section>
  );
}
