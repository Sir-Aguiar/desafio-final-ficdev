"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFCheckBox } from "@/components/rhf";
import {
  itensDeComplementacao,
  mensagemDaFalha,
  retomarAnalise,
  type ItemDeComplementacao,
  type Manifestacao,
} from "../acesso";
import { retomadaSchema, type RetomadaForm } from "../schemas/retomada";

type RetomadaModalProps = {
  open: boolean;
  manifestacao: Manifestacao;
  onClose: () => void;
  onConcluido: (manifestacao: Manifestacao) => void;
};

export function RetomadaModal({ open, ...props }: RetomadaModalProps) {
  if (!open) return null;
  return <RetomadaFormulario {...props} />;
}

function rotuloDoItem(item: string) {
  return itensDeComplementacao[item as ItemDeComplementacao]?.rotulo ?? item;
}

function RetomadaFormulario({
  manifestacao,
  onClose,
  onConcluido,
}: Omit<RetomadaModalProps, "open">) {
  const abertas = manifestacao.pendencias.filter((pendencia) => !pendencia.resolvidaEm);
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RetomadaForm>({
    resolver: zodResolver(retomadaSchema),
    defaultValues: {
      resolvidas: Object.fromEntries(abertas.map((pendencia) => [pendencia.id, true])),
    },
  });

  async function confirmar(dados: RetomadaForm) {
    clearErrors("root");
    if (!Object.values(dados.resolvidas).some(Boolean)) {
      setError("root", { message: "Marque ao menos uma pendência atendida." });
      return;
    }
    try {
      onConcluido(await retomarAnalise(manifestacao.id, manifestacao.revisao, dados));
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
          Retomar análise
        </DialogTitle>
        <DialogContent
          sx={{ px: { xs: 2, sm: 3 }, display: "flex", flexDirection: "column", gap: 2 }}
        >
          <p className="text-base leading-6 text-muted">
            Marque o que o manifestante enviou. As pendências não marcadas
            continuam abertas, e a manifestação volta para análise.
          </p>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <fieldset className="flex flex-col gap-1">
            <legend className="sr-only">Pendências atendidas</legend>
            {abertas.map((pendencia) => (
              <RHFCheckBox
                key={pendencia.id}
                control={control}
                name={`resolvidas.${pendencia.id}`}
                label={rotuloDoItem(pendencia.item)}
                errors={errors}
                disabled={isSubmitting}
              />
            ))}
          </fieldset>
        </DialogContent>
        <DialogActions
          sx={{ px: { xs: 2, sm: 3 }, pb: { xs: 2, sm: 3 }, pt: 0, flexWrap: "wrap", gap: 1 }}
        >
          <Button type="button" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Retomar análise
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
