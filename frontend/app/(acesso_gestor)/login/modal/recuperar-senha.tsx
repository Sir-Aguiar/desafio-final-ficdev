"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import { mensagemDaFalha, solicitarRecuperacao } from "../acesso";
import {
  recuperarSenhaSchema,
  type RecuperarSenhaForm,
} from "../schemas/recuperar-senha";

type RecuperarSenhaModalProps = {
  open: boolean;
  email: string;
  onClose: () => void;
};

export function RecuperarSenhaModal({
  open,
  email,
  onClose,
}: RecuperarSenhaModalProps) {
  if (!open) return null;

  return <RecuperarSenhaForm email={email} onClose={onClose} />;
}

function RecuperarSenhaForm({
  email,
  onClose,
}: Omit<RecuperarSenhaModalProps, "open">) {
  const [sucesso, setSucesso] = useState("");
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RecuperarSenhaForm>({
    resolver: zodResolver(recuperarSenhaSchema),
    defaultValues: { email },
    reValidateMode: "onChange",
  });

  async function confirmar(dados: RecuperarSenhaForm) {
    setSucesso("");
    clearErrors("root");
    try {
      await solicitarRecuperacao(dados);
      setSucesso(
        "Se houver uma conta ativa para este e-mail, enviaremos um link para redefinir a senha.",
      );
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      setError("email", { message: falha.message });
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
          sx: {
            width: "100%",
            maxWidth: 440,
            m: 2,
            borderRadius: "4px",
          },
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
          Recuperar senha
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
            Enviaremos um link para este e-mail. Abra a mensagem para definir
            uma nova senha.
          </p>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
          <RHFTextField
            control={control}
            name="email"
            label="E-mail"
            errors={errors}
            autoComplete="email"
            disabled={isSubmitting || Boolean(sucesso)}
          />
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
          <Button
            type="submit"
            variant="contained"
            loading={isSubmitting}
            disabled={Boolean(sucesso)}
          >
            Confirmar
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
