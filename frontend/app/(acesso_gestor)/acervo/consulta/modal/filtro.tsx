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
import type { OpcaoAcervo } from "../acesso";
import { filtroSchema, type FiltroForm } from "../schemas/filtro";

const situacoes = [
  { value: "", label: "Todos" },
  { value: "true", label: "Ativos" },
  { value: "false", label: "Inativos" },
] as const;

export function FiltroModal({
  valores,
  servicos,
  onClose,
  onAplicar,
}: {
  valores: FiltroForm;
  servicos: OpcaoAcervo[];
  onClose: () => void;
  onAplicar: (valores: FiltroForm) => void;
}) {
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
          Filtrar acervo
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 3, px: 3 }}>
          <RHFSelect
            control={control}
            name="servicoId"
            label="Serviço"
            errors={errors}
            helperText="Deixe todos para ver o acervo inteiro."
          >
            <MenuItem value="">Todos</MenuItem>
            {servicos.map((servico) => (
              <MenuItem key={servico.id} value={servico.id}>
                {servico.nome}
              </MenuItem>
            ))}
          </RHFSelect>
          <fieldset className="flex flex-col gap-2">
            <legend id="situacao-documento" className="text-base">
              Situação
            </legend>
            <RHFRadioGroup
              control={control}
              name="ativo"
              errors={errors}
              options={situacoes}
              labelId="situacao-documento"
              helperText="Escolha quais documentos entram na lista."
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
