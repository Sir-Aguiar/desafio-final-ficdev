"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import { cadastrarServico, mensagemDaFalha } from "./acesso";
import {
  servicoSchema,
  valoresIniciais,
  type ServicoForm,
} from "./schemas/servico";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

export function FormularioServico() {
  const [sucesso, setSucesso] = useState("");
  const {
    control,
    clearErrors,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ServicoForm>({
    resolver: zodResolver(servicoSchema),
    defaultValues: valoresIniciais,
    reValidateMode: "onChange",
  });

  async function enviar(dados: ServicoForm) {
    setSucesso("");
    clearErrors("root");
    try {
      await cadastrarServico(dados);
      setSucesso("Serviço cadastrado.");
      reset(valoresIniciais);
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      for (const [campo, message] of Object.entries(falha.campos)) {
        if (message) setError(campo as keyof ServicoForm, { message });
      }
    }
  }

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-7">Cadastrar serviço</h1>
        <p className="text-base leading-6 text-muted">
          Informe o código, o nome e a descrição do serviço da SES-MT.
        </p>
      </header>

      <form className="flex flex-col gap-6" onSubmit={handleSubmit(enviar)} noValidate>
        {errors.root?.message ? (
          <Alert severity="error">{errors.root.message}</Alert>
        ) : null}
        {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}

        <section className={cartao}>
          <h2 className="text-xl leading-6 font-medium">Dados do serviço</h2>
          <div className="flex flex-col gap-4 sm:flex-row">
            <RHFTextField
              control={control}
              name="codigo"
              label="Código"
              errors={errors}
              helperText="Obrigatório."
              disabled={isSubmitting}
            />
            <RHFTextField
              control={control}
              name="nome"
              label="Nome"
              errors={errors}
              helperText="Obrigatório. Use ao menos 3 caracteres."
              disabled={isSubmitting}
            />
          </div>
          <RHFTextField
            control={control}
            name="descricao"
            label="Descrição"
            errors={errors}
            helperText="Obrigatório."
            disabled={isSubmitting}
            multiline
            minRows={3}
          />
        </section>

        <div className="flex flex-wrap items-center justify-end gap-4">
          <Button
            type="button"
            variant="outlined"
            disabled={isSubmitting}
            onClick={() => {
              setSucesso("");
              clearErrors();
              reset(valoresIniciais);
            }}
          >
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Cadastrar serviço
          </Button>
        </div>
      </form>
    </div>
  );
}
