"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import type { Relatorio } from "../acesso";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import { gerarMinuta, mensagemDaFalha } from "../acesso";
import {
  categorias,
  situacoes,
  gerarSchema,
  valoresIniciais,
  type GerarForm,
} from "../schemas/gerar";

type GerarMinutaModalProps = {
  open: boolean;
  anterior?: Relatorio;
  onClose: () => void;
  onGerada: (id: string) => void;
};

export function GerarMinutaModal({
  open,
  onClose,
  onGerada,
  anterior,
}: GerarMinutaModalProps) {
  if (!open) return null;
  return (
    <GerarMinutaForm
      anterior={anterior}
      onClose={onClose}
      onGerada={onGerada}
    />
  );
}

function GerarMinutaForm({
  onClose,
  onGerada,
  anterior,
}: Omit<GerarMinutaModalProps, "open">) {
  const {
    control,
    register,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<GerarForm>({
    resolver: zodResolver(gerarSchema),
    defaultValues: anterior
      ? {
          ...anterior.periodo,
          categorias:
            anterior.filtros.categorias ??
            (anterior.filtros.categoria ? [anterior.filtros.categoria] : []),
          situacoes: anterior.filtros.situacoes ?? [],
        }
      : valoresIniciais(),
    reValidateMode: "onChange",
  });

  async function confirmar(dados: GerarForm) {
    clearErrors("root");
    try {
      const id = await gerarMinuta(dados, anterior);
      onGerada(id);
    } catch (error) {
      setError("root", { message: mensagemDaFalha(error).message });
    }
  }

  return (
    <Dialog
      open
      onClose={() => {
        if (!isSubmitting) onClose();
      }}
      fullWidth
      slotProps={{
        paper: {
          sx: { width: "100%", maxWidth: 480, m: 2, borderRadius: "4px" },
        },
      }}
    >
      <form onSubmit={handleSubmit(confirmar)} noValidate>
        <DialogTitle
          sx={{
            px: { xs: 2, sm: 3 },
            pt: { xs: 2, sm: 3 },
            pb: 1,
            fontSize: { xs: 20, sm: 24 },
            fontWeight: 400,
          }}
        >
          Gerar minuta
        </DialogTitle>
        <DialogContent
          sx={{
            px: { xs: 2, sm: 3 },
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <p className="text-xs leading-4 text-muted">
            O sistema calcula os indicadores do período e redige a minuta. Ela
            entra na fila aguardando revisão.
          </p>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <div className="flex flex-col gap-4 pt-2 sm:flex-row">
            <RHFTextField
              control={control}
              name="inicio"
              label="Início do período"
              type="date"
              errors={errors}
              disabled={isSubmitting}
              slotProps={{ inputLabel: { shrink: true } }}
            />
            <RHFTextField
              control={control}
              name="fim"
              label="Fim do período"
              type="date"
              errors={errors}
              disabled={isSubmitting}
              slotProps={{ inputLabel: { shrink: true } }}
            />
          </div>
          <p className="text-sm">
            Inclui as semanas cuja segunda-feira está entre as datas. Deixe os
            filtros em branco para incluir todas as opções.
          </p>
          <fieldset disabled={isSubmitting}>
            <legend>Categorias</legend>
            {categorias.slice(1).map((c) => (
              <label key={c.value} className="block text-sm py-1">
                <input
                  type="checkbox"
                  {...register("categorias")}
                  value={c.value}
                />{" "}
                {c.label}
              </label>
            ))}
          </fieldset>
          <fieldset disabled={isSubmitting}>
            <legend>Situações da fila e da distribuição atual</legend>
            {situacoes.map((c) => (
              <label key={c} className="block text-sm py-1">
                <input type="checkbox" {...register("situacoes")} value={c} />{" "}
                {c.replaceAll("_", " ").toLowerCase()}
              </label>
            ))}
          </fieldset>
        </DialogContent>
        <DialogActions
          sx={{
            px: { xs: 2, sm: 3 },
            pb: { xs: 2, sm: 3 },
            pt: 0,
            flexWrap: "wrap",
            gap: 1,
          }}
        >
          <Button type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Gerar minuta
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
