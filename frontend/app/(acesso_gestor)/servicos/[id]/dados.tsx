"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RHFCheckBox, RHFTextField } from "@/components/rhf";
import { editarServico, mensagemDaFalha, type ServicoDetalhe } from "./acesso";
import { servicoSchema, type ServicoEdicao } from "./schemas/servico";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

export function DadosServico({
  servico,
  onSalvo,
}: {
  servico: ServicoDetalhe;
  onSalvo: (servico: Pick<ServicoDetalhe, "nome" | "descricao" | "ativo">) => void;
}) {
  const [sucesso, setSucesso] = useState("");
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ServicoEdicao>({
    resolver: zodResolver(servicoSchema),
    defaultValues: {
      nome: servico.nome,
      descricao: servico.descricao,
      ativo: servico.ativo,
    },
    reValidateMode: "onChange",
  });

  async function enviar(dados: ServicoEdicao) {
    setSucesso("");
    clearErrors("root");
    try {
      const salvo = await editarServico(servico.id, dados);
      onSalvo({
        nome: salvo.nome,
        descricao: salvo.descricao,
        ativo: salvo.ativo,
      });
      setSucesso("Serviço atualizado.");
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      if (falha.campo === "nome" || falha.campo === "descricao") {
        setError(falha.campo, { message: falha.message });
      }
    }
  }

  return (
    <section className={cartao}>
      <h2 className="text-xl leading-6 font-medium">Dados do serviço</h2>
      <p className="text-base leading-6">
        Código <span className="font-medium">{servico.codigo}</span>
      </p>
      <form className="flex flex-col gap-4" onSubmit={handleSubmit(enviar)} noValidate>
        {errors.root?.message ? <Alert severity="error">{errors.root.message}</Alert> : null}
        {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
        <RHFTextField
          control={control}
          name="nome"
          label="Nome"
          errors={errors}
          helperText="Obrigatório. Pelo menos 3 caracteres."
          disabled={isSubmitting}
        />
        <RHFTextField
          control={control}
          name="descricao"
          label="Descrição"
          errors={errors}
          helperText="Obrigatório."
          disabled={isSubmitting}
        />
        <RHFCheckBox
          control={control}
          name="ativo"
          label="Serviço ativo"
          errors={errors}
          disabled={isSubmitting}
        />
        <div className="flex justify-end">
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Salvar serviço
          </Button>
        </div>
      </form>
    </section>
  );
}
