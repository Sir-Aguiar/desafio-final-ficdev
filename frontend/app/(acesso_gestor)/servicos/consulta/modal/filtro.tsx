"use client";

import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFRadioGroup, RHFSelect } from "@/components/rhf";
import { filtroSchema, type FiltroForm } from "../schemas/filtro";

type FiltroModalProps = {
  valores: FiltroForm;
  onClose: () => void;
  onAplicar: (valores: FiltroForm) => void;
};

const situacoes = [
  { value: "", label: "Todos" },
  { value: "true", label: "Ativos" },
  { value: "false", label: "Inativos" },
] as const;

const sentidos = [
  { value: "asc", label: "Crescente" },
  { value: "desc", label: "Decrescente" },
] as const;

export function FiltroModal({ valores, onClose, onAplicar }: FiltroModalProps) {
  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FiltroForm>({
    resolver: zodResolver(filtroSchema),
    defaultValues: valores,
    reValidateMode: "onChange",
  });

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
      <form
        onSubmit={handleSubmit((dados) => {
          onAplicar(dados);
          onClose();
        })}
        noValidate
      >
        <DialogTitle sx={{ px: 3, pt: 3, pb: 1, fontSize: 24, fontWeight: 400 }}>
          Filtrar e ordenar
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 3, px: 3 }}>
          <fieldset className="flex flex-col gap-2">
            <legend id="situacao-servico" className="text-base">
              Situação
            </legend>
            <RHFRadioGroup
              control={control}
              name="ativo"
              errors={errors}
              options={situacoes}
              labelId="situacao-servico"
              helperText="Escolha quais serviços entram na lista."
            />
          </fieldset>
          <RHFSelect
            control={control}
            name="sort"
            label="Ordenar por"
            errors={errors}
            helperText="O código desempata quando o campo escolhido repete."
          >
            <MenuItem value="criadoEm">Data de cadastro</MenuItem>
            <MenuItem value="nome">Nome</MenuItem>
            <MenuItem value="codigo">Código</MenuItem>
          </RHFSelect>
          <fieldset className="flex flex-col gap-2">
            <legend id="sentido-ordenacao" className="text-base">
              Sentido
            </legend>
            <RHFRadioGroup
              control={control}
              name="order"
              errors={errors}
              options={sentidos}
              labelId="sentido-ordenacao"
              helperText="Crescente começa pelo menor valor."
            />
          </fieldset>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 2 }}>
          <Button type="button" variant="outlined" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained">
            Aplicar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
