"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RHFCheckBox, RHFTextField } from "@/components/rhf";
import {
  mensagemDaFalha,
  mensagemSessaoInvalida,
  solicitarEntrada,
} from "./acesso";
import { RecuperarSenhaModal } from "./modal/recuperar-senha";
import { loginSchema, type LoginForm } from "./schemas/login";

export function FormularioLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [enviou, setEnviou] = useState(false);
  const [recuperarAberto, setRecuperarAberto] = useState(false);
  const [emailRecuperacao, setEmailRecuperacao] = useState("");
  const [senhaVisivel, setSenhaVisivel] = useState(false);
  const {
    control,
    clearErrors,
    getValues,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", senha: "", lembrar: false },
    reValidateMode: "onChange",
  });

  async function entrar(dados: LoginForm) {
    setEnviou(true);
    clearErrors("root");
    try {
      await solicitarEntrada(dados);
      router.replace("/acervo");
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
    }
  }

  const alerta =
    errors.root?.message ??
    (!enviou && params.get("sessao") === "invalida"
      ? mensagemSessaoInvalida
      : null);

  return (
    <section className="flex w-full max-w-[440px] flex-col gap-6 rounded-control bg-paper p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl leading-7 sm:text-2xl sm:leading-8">Entrar</h1>
        <p className="text-xs leading-4 text-muted">
          Use seu e-mail e senha para acessar o acervo.
        </p>
      </header>

      <form onSubmit={handleSubmit(entrar)} noValidate>
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={isSubmitting}>
          {alerta ? <Alert severity="error">{alerta}</Alert> : null}
          <RHFTextField
            control={control}
            name="email"
            label="E-mail"
            errors={errors}
            autoComplete="email"
          />
          <RHFTextField
            control={control}
            name="senha"
            label="Senha"
            type={senhaVisivel ? "text" : "password"}
            errors={errors}
            autoComplete="current-password"
            slotProps={{
              input: {
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      type="button"
                      edge="end"
                      aria-label={senhaVisivel ? "Ocultar senha" : "Mostrar senha"}
                      aria-pressed={senhaVisivel}
                      onClick={() => setSenhaVisivel((visivel) => !visivel)}
                    >
                      {senhaVisivel ? <OlhoRiscado /> : <Olho />}
                    </IconButton>
                  </InputAdornment>
                ),
              },
            }}
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <RHFCheckBox
              control={control}
              name="lembrar"
              label="Lembrar de mim"
              errors={errors}
              formControlProps={{ fullWidth: false }}
            />
            <Button
              type="button"
              onClick={() => {
                setEmailRecuperacao(getValues("email"));
                setRecuperarAberto(true);
              }}
            >
              Esqueci minha senha
            </Button>
          </div>
          <Button
            type="submit"
            variant="contained"
            fullWidth
            loading={isSubmitting}
          >
            Entrar
          </Button>
        </fieldset>
      </form>

      <RecuperarSenhaModal
        open={recuperarAberto}
        email={emailRecuperacao}
        onClose={() => setRecuperarAberto(false)}
      />
    </section>
  );
}

function Olho() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 5c5.2 0 9.3 3.4 10.8 7-1.5 3.6-5.6 7-10.8 7S2.7 15.6 1.2 12C2.7 8.4 6.8 5 12 5zm0 2C8 7 4.7 9.6 3.4 12 4.7 14.4 8 17 12 17s7.3-2.6 8.6-5C19.3 9.6 16 7 12 7zm0 1.8a3.2 3.2 0 1 1 0 6.4 3.2 3.2 0 0 1 0-6.4zm0 2a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z"
      />
    </svg>
  );
}

function OlhoRiscado() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M3.3 2.3 21.7 20.7l-1.4 1.4-3.1-3.1A12 12 0 0 1 12 21C6.8 21 2.7 17.6 1.2 14c.8-1.9 2.2-3.6 4-4.9L1.9 3.7 3.3 2.3zM12 7c.7 0 1.4.1 2 .3l-1.5 1.5a3.2 3.2 0 0 0-4.2 4.2L6.8 14.5C5.2 13.4 4 11.9 3.4 12 4.7 9.6 8 7 12 7zm8.6 5c-.5 1.1-1.3 2.2-2.3 3.1l-1.5-1.5c.5-.5.8-1.1.8-1.8 0-.4-.1-.8-.2-1.1l1.6-1.6c.9.8 1.6 1.8 2 2.9z"
      />
    </svg>
  );
}
