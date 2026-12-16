"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useState } from "react";
import { RHFCheckBox } from "@/components/rhf";
import {
  configurarVinculo,
  mensagemDaFalha,
  type ServicoDetalhe,
  type Vinculo,
} from "./acesso";
import {
  categoriasFixas,
  vinculoInativo,
  vinculoSchema,
  type CodigoCategoria,
  type VinculoForm,
} from "./schemas/vinculo";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

function valoresDoVinculo(vinculo: Vinculo | undefined): VinculoForm {
  const habilitadas = new Set(vinculo?.acoesHabilitadas ?? []);
  return {
    ativo: vinculo?.ativo ?? false,
    ORIENTAR: habilitadas.has("ORIENTAR"),
    CONFERIR: habilitadas.has("CONFERIR"),
    ABRIR: habilitadas.has("ABRIR"),
    ACOMPANHAR: habilitadas.has("ACOMPANHAR"),
  };
}

function CartaoVinculo({
  servicoId,
  categoria,
  vinculo,
  onSalvo,
}: {
  servicoId: string;
  categoria: (typeof categoriasFixas)[number];
  vinculo: Vinculo | undefined;
  onSalvo: (vinculo: Vinculo) => void;
}) {
  const [sucesso, setSucesso] = useState("");
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<VinculoForm>({
    resolver: zodResolver(vinculoSchema),
    defaultValues: vinculo ? valoresDoVinculo(vinculo) : vinculoInativo,
    reValidateMode: "onChange",
  });

  async function enviar(dados: VinculoForm) {
    setSucesso("");
    clearErrors("root");
    const acoes = categoria.acoes
      .map((acao) => acao.valor)
      .filter((acao) => dados[acao]);
    try {
      const salvo = await configurarVinculo(servicoId, categoria.codigo, {
        ativo: dados.ativo,
        acoes,
      });
      onSalvo(salvo);
      setSucesso("Vínculo salvo.");
    } catch (error) {
      setError("root", { message: mensagemDaFalha(error).message });
    }
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-control border border-black/12 p-4"
      onSubmit={handleSubmit(enviar)}
      noValidate
    >
      <h3 className="text-base leading-6 font-medium">{categoria.nome}</h3>
      {errors.root?.message ? <Alert severity="error">{errors.root.message}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      <RHFCheckBox
        control={control}
        name="ativo"
        label="Vínculo ativo"
        errors={errors}
        disabled={isSubmitting}
      />
      <fieldset className="flex flex-col gap-2">
        <legend className="text-sm text-muted">Ações habilitadas</legend>
        {categoria.acoes.map((acao) => (
          <RHFCheckBox
            key={acao.valor}
            control={control}
            name={acao.valor}
            label={acao.rotulo}
            errors={errors}
            disabled={isSubmitting}
          />
        ))}
      </fieldset>
      <div className="flex justify-end">
        <Button type="submit" variant="contained" loading={isSubmitting}>
          Salvar vínculo
        </Button>
      </div>
    </form>
  );
}

export function VinculosServico({
  servico,
  onSalvo,
}: {
  servico: ServicoDetalhe;
  onSalvo: (vinculo: Vinculo) => void;
}) {
  const porCodigo = new Map<CodigoCategoria, Vinculo>(
    servico.categorias.map((vinculo) => [vinculo.categoriaCodigo, vinculo]),
  );

  return (
    <section className={cartao}>
      <h2 className="text-xl leading-6 font-medium">Categorias e ações</h2>
      <p className="text-base leading-6 text-muted">
        Cada categoria guarda as ações que o serviço pode executar.
      </p>
      <div className="flex flex-col gap-4">
        {categoriasFixas.map((categoria) => (
          <CartaoVinculo
            key={categoria.codigo}
            servicoId={servico.id}
            categoria={categoria}
            vinculo={porCodigo.get(categoria.codigo)}
            onSalvo={onSalvo}
          />
        ))}
      </div>
    </section>
  );
}
