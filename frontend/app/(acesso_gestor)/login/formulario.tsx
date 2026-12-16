"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import { solicitarEntrada } from "./acesso";
import { loginSchema, type LoginForm } from "./schemas/login";

export function FormularioLogin() {
  const router = useRouter();
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", senha: "" },
    reValidateMode: "onChange",
  });

  async function entrar(dados: LoginForm) {
    clearErrors("root");
    try {
      await solicitarEntrada(dados);
      router.push("/manifestacoes");
    } catch (falha) {
      setError("root", {
        message: falha instanceof Error ? falha.message : "Falha ao entrar.",
      });
    }
  }

  return (
    <section className="flex w-full max-w-[440px] flex-col gap-6 rounded-control bg-paper p-4 shadow-sm sm:p-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-xl leading-7 sm:text-2xl sm:leading-8">Entrar</h1>
        <p className="text-xs leading-4 text-muted">
          Use seu e-mail e senha para analisar pedidos e manifestações.
        </p>
      </header>

      <form
        className="flex flex-col gap-4"
        onSubmit={handleSubmit(entrar)}
        noValidate
      >
        {errors.root?.message ? (
          <Alert severity="error">{errors.root.message}</Alert>
        ) : null}
        <RHFTextField
          control={control}
          name="email"
          label="E-mail"
          errors={errors}
          autoComplete="email"
          disabled={isSubmitting}
        />
        <RHFTextField
          control={control}
          name="senha"
          label="Senha"
          type="password"
          errors={errors}
          autoComplete="current-password"
          disabled={isSubmitting}
        />
        <Button
          type="submit"
          variant="contained"
          fullWidth
          loading={isSubmitting}
        >
          Entrar
        </Button>
      </form>
    </section>
  );
}
