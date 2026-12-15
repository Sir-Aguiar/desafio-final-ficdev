"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import MenuItem from "@mui/material/MenuItem";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFSelect, RHFTextField } from "@/components/rhf";
import {
  itensDeComplementacao,
  mensagemDaFalha,
  pedirComplementacao,
  type ItemDeComplementacao,
  type Manifestacao,
} from "../acesso";
import {
  complementacaoSchema,
  type ComplementacaoForm,
} from "../schemas/complementacao";

type ComplementacaoModalProps = {
  open: boolean;
  manifestacao: Manifestacao;
  onClose: () => void;
  onConcluido: (manifestacao: Manifestacao) => void;
};

export function ComplementacaoModal({ open, ...props }: ComplementacaoModalProps) {
  if (!open) return null;
  return <ComplementacaoFormulario {...props} />;
}

function ComplementacaoFormulario({
  manifestacao,
  onClose,
  onConcluido,
}: Omit<ComplementacaoModalProps, "open">) {
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ComplementacaoForm>({
    resolver: zodResolver(complementacaoSchema),
    defaultValues: { item: undefined, orientacao: "" },
    reValidateMode: "onChange",
  });

  async function confirmar(dados: ComplementacaoForm) {
    clearErrors("root");
    try {
      onConcluido(
        await pedirComplementacao(manifestacao.id, manifestacao.revisao, dados),
      );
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
        paper: { sx: { width: "100%", maxWidth: 520, m: 2, borderRadius: "4px" } },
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
          Pedir complementação
        </DialogTitle>
        <DialogContent
          sx={{ px: { xs: 2, sm: 3 }, display: "flex", flexDirection: "column", gap: 2 }}
        >
          <p className="text-base leading-6 text-muted">
            O manifestante recebe o pedido pelo canal de acompanhamento. A
            manifestação fica aguardando complementação até a resposta.
          </p>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <RHFSelect
            control={control}
            name="item"
            label="O que falta"
            errors={errors}
            disabled={isSubmitting}
            formControlProps={{ sx: { mt: 1 } }}
          >
            {(Object.keys(itensDeComplementacao) as ItemDeComplementacao[]).map((chave) => (
              <MenuItem key={chave} value={chave}>
                {itensDeComplementacao[chave].rotulo}
              </MenuItem>
            ))}
          </RHFSelect>
          <RHFTextField
            control={control}
            name="orientacao"
            label="Orientação ao manifestante (opcional)"
            errors={errors}
            multiline
            minRows={3}
            disabled={isSubmitting}
            helperText="Explique, em linguagem simples, o que enviar e como."
          />
        </DialogContent>
        <DialogActions
          sx={{ px: { xs: 2, sm: 3 }, pb: { xs: 2, sm: 3 }, pt: 0, flexWrap: "wrap", gap: 1 }}
        >
          <Button type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Enviar pedido
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
