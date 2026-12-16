"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RHFCheckBox, RHFTextField } from "@/components/rhf";
import {
  mensagemDaFalha,
  mensagemSessaoInvalida,
  solicitarEntrada,
  solicitarMtLogin,
} from "./acesso";
import { RecuperarSenhaModal } from "./modal/recuperar-senha";
import { loginSchema, type LoginForm } from "./schemas/login";

export function FormularioLogin() {
  const router = useRouter();
  const params = useSearchParams();
  const [enviou, setEnviou] = useState(false);
  const [recuperarAberto, setRecuperarAberto] = useState(false);
  const [emailRecuperacao, setEmailRecuperacao] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [mtCarregando, setMtCarregando] = useState(false);
  const [mtErro, setMtErro] = useState("");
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

  const ocupado = isSubmitting || mtCarregando;

  async function entrar(dados: LoginForm) {
    setEnviou(true);
    setSucesso("");
    setMtErro("");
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

  async function entrarComMt() {
    setSucesso("");
    setMtErro("");
    setMtCarregando(true);
    try {
      await solicitarMtLogin();
      setSucesso("Consulta ao MT Login aceita.");
    } catch (error) {
      setMtErro(mensagemDaFalha(error).message);
    } finally {
      setMtCarregando(false);
    }
  }

  return (
    <section className="flex w-full max-w-[440px] flex-col gap-6 rounded-control bg-paper p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl leading-7 sm:text-2xl sm:leading-8">Entrar</h1>
        <p className="text-xs leading-4 text-muted">
          Use seu e-mail e senha para acessar o acervo.
        </p>
      </header>

      <form onSubmit={handleSubmit(entrar)} noValidate>
        <fieldset className="flex min-w-0 flex-col gap-4" disabled={ocupado}>
          {alerta ? <Alert severity="error">{alerta}</Alert> : null}
          {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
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
            type="password"
            errors={errors}
            autoComplete="current-password"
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
            disabled={mtCarregando}
          >
            Entrar
          </Button>
          <p className="text-center text-xs text-muted">ou</p>
          {mtErro ? <Alert severity="error">{mtErro}</Alert> : null}
          <Button
            type="button"
            variant="outlined"
            fullWidth
            loading={mtCarregando}
            disabled={isSubmitting}
            onClick={entrarComMt}
          >
            Entrar com MT Login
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
