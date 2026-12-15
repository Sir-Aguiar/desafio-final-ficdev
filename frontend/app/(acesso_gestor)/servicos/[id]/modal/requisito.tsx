"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFCheckBox, RHFTextField } from "@/components/rhf";
import {
  cadastrarRequisito,
  editarRequisito,
  mensagemDaFalha,
  type Requisito,
} from "../acesso";
import {
  requisitoNovo,
  requisitoSchema,
  type RequisitoForm,
} from "../schemas/requisito";

type RequisitoModalProps = {
  servicoId: string;
  requisito: Requisito | null;
  onClose: () => void;
  onSalvo: () => void;
};

export function RequisitoModal({
  servicoId,
  requisito,
  onClose,
  onSalvo,
}: RequisitoModalProps) {
  const edicao = requisito !== null;
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RequisitoForm>({
    resolver: zodResolver(requisitoSchema),
    defaultValues: requisito
      ? {
          codigo: requisito.codigo,
          nome: requisito.nome,
          obrigatorio: requisito.obrigatorio,
          ativo: requisito.ativo,
        }
      : requisitoNovo,
    reValidateMode: "onChange",
  });

  async function enviar(dados: RequisitoForm) {
    clearErrors("root");
    try {
      if (requisito) {
        await editarRequisito(servicoId, requisito.id, dados);
      } else {
        await cadastrarRequisito(servicoId, dados);
      }
      onSalvo();
      onClose();
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      if (falha.campo === "codigo" || falha.campo === "nome") {
        setError(falha.campo, { message: falha.message });
      }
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
      <form onSubmit={handleSubmit(enviar)} noValidate>
        <DialogTitle sx={{ px: 3, pt: 3, pb: 1, fontSize: 24, fontWeight: 400 }}>
          {edicao ? "Editar requisito" : "Cadastrar requisito"}
        </DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, px: 3 }}>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <RHFTextField
            control={control}
            name="codigo"
            label="Código"
            errors={errors}
            helperText={edicao ? "O código não muda." : "Obrigatório. Único neste serviço."}
            disabled={isSubmitting || edicao}
          />
          <RHFTextField
            control={control}
            name="nome"
            label="Nome"
            errors={errors}
            helperText="Obrigatório."
            disabled={isSubmitting}
          />
          <RHFCheckBox
            control={control}
            name="obrigatorio"
            label="Obrigatório"
            errors={errors}
            disabled={isSubmitting}
          />
          {edicao ? (
            <RHFCheckBox
              control={control}
              name="ativo"
              label="Requisito ativo"
              errors={errors}
              disabled={isSubmitting}
            />
          ) : null}
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 2 }}>
          <Button type="button" variant="outlined" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Salvar requisito
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
