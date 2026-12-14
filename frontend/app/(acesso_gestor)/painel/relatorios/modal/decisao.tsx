"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import {
  decidir,
  mensagemDaFalha,
  type Relatorio,
  type TipoDecisao,
} from "../acesso";
import { decisaoSchema, type DecisaoForm } from "../schemas/decisao";

const textos: Record<
  TipoDecisao,
  { titulo: string; explicacao: string; campo: string; confirmar: string }
> = {
  APROVADO: {
    titulo: "Aprovar relatório",
    explicacao:
      "A versão aprovada fica disponível ao gestor e não pode mais ser editada. Aprovar este relatório não aprova nenhuma solicitação individual.",
    campo: "Observação (opcional)",
    confirmar: "Aprovar",
  },
  CORRECAO: {
    titulo: "Solicitar correção",
    explicacao:
      "Uma nova versão será gerada automaticamente e passará por nova revisão.",
    campo: "O que precisa ser corrigido",
    confirmar: "Solicitar correção",
  },
  REPROVADO: {
    titulo: "Reprovar relatório",
    explicacao:
      "O relatório fica bloqueado e não é publicado. Para o mesmo período, será preciso gerar uma nova minuta.",
    campo: "Motivo da reprovação",
    confirmar: "Reprovar",
  },
};

type DecisaoModalProps = {
  decisao: TipoDecisao | null;
  relatorioId: string;
  versao: number;
  onClose: () => void;
  onDecidido: (relatorio: Relatorio) => void;
};

export function DecisaoModal({ decisao, ...props }: DecisaoModalProps) {
  if (!decisao) return null;
  return <DecisaoFormulario key={decisao} decisao={decisao} {...props} />;
}

function DecisaoFormulario({
  decisao,
  relatorioId,
  versao,
  onClose,
  onDecidido,
}: Omit<DecisaoModalProps, "decisao"> & { decisao: TipoDecisao }) {
  const texto = textos[decisao];
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DecisaoForm>({
    resolver: zodResolver(decisaoSchema),
    defaultValues: { decisao, justificativa: "" },
    reValidateMode: "onChange",
  });

  async function confirmar(dados: DecisaoForm) {
    clearErrors("root");
    try {
      onDecidido(await decidir(relatorioId, versao, dados));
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
          sx: { width: "100%", maxWidth: 520, m: 2, borderRadius: "4px" },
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
          {texto.titulo}
        </DialogTitle>
        <DialogContent
          sx={{
            px: { xs: 2, sm: 3 },
            display: "flex",
            flexDirection: "column",
            gap: 2,
          }}
        >
          <p className="text-base leading-6 text-muted">
            Decisão sobre a versão {versao} da minuta. {texto.explicacao}
          </p>
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <RHFTextField
            control={control}
            name="justificativa"
            label={texto.campo}
            errors={errors}
            multiline
            minRows={3}
            disabled={isSubmitting}
            sx={{ mt: 1 }}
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
            color={decisao === "REPROVADO" ? "error" : "primary"}
            loading={isSubmitting}
          >
            {texto.confirmar}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
