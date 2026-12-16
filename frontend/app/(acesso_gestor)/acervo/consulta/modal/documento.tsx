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
import { RHFCheckBox, RHFSelect, RHFTextField } from "@/components/rhf";
import {
  editarDocumento,
  mensagemDaFalha,
  type DocumentoListado,
  type OpcaoAcervo,
} from "../acesso";
import { documentoSchema, type DocumentoEdicao } from "../schemas/documento";

function dataParaCampo(valor: string | null) {
  if (!valor) return "";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return "";
  const dia = String(data.getUTCDate()).padStart(2, "0");
  const mes = String(data.getUTCMonth() + 1).padStart(2, "0");
  return `${dia}/${mes}/${data.getUTCFullYear()}`;
}

function comAtual(opcoes: OpcaoAcervo[], id: string, nome: string) {
  if (opcoes.some((opcao) => opcao.id === id)) return opcoes;
  return [{ id, nome }, ...opcoes];
}

export function DocumentoModal({
  documento,
  tipos,
  servicos,
  onClose,
  onSalvo,
}: {
  documento: DocumentoListado;
  tipos: OpcaoAcervo[];
  servicos: OpcaoAcervo[];
  onClose: () => void;
  onSalvo: () => void;
}) {
  const tiposDoCampo = comAtual(tipos, documento.tipo, documento.tipo);
  const servicosDoCampo = comAtual(servicos, documento.servicoId, "Serviço inativo");
  const {
    control,
    clearErrors,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DocumentoEdicao>({
    resolver: zodResolver(documentoSchema),
    defaultValues: {
      titulo: documento.titulo,
      tipo: documento.tipo,
      servico: documento.servicoId,
      descricao: documento.descricao ?? "",
      autor: documento.autor ?? "",
      inicioVigencia: dataParaCampo(documento.inicioVigencia),
      fimVigencia: dataParaCampo(documento.fimVigencia),
      tags: documento.tags.join(", "),
      ativo: documento.ativo,
    },
    reValidateMode: "onChange",
  });

  async function enviar(dados: DocumentoEdicao) {
    clearErrors("root");
    try {
      await editarDocumento(documento.id, dados);
      onSalvo();
      onClose();
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      if (falha.campo) setError(falha.campo, { message: falha.message });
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
          sx: { width: "100%", maxWidth: 640, m: 2, borderRadius: "4px" },
        },
      }}
    >
      <form onSubmit={handleSubmit(enviar)} noValidate>
        <DialogTitle sx={{ px: 3, pt: 3, pb: 1, fontSize: 24, fontWeight: 400 }}>
          Editar documento
        </DialogTitle>
        <DialogContent
          sx={{ display: "flex", flexDirection: "column", gap: 2, px: 3, "&&&": { pt: 1 } }}
        >
          {errors.root?.message ? (
            <Alert severity="error">{errors.root.message}</Alert>
          ) : null}
          <RHFTextField
            control={control}
            name="titulo"
            label="Título"
            errors={errors}
            helperText="Obrigatório."
            disabled={isSubmitting}
          />
          <RHFSelect
            control={control}
            name="tipo"
            label="Tipo"
            errors={errors}
            helperText="Obrigatório."
            disabled={isSubmitting}
          >
            {tiposDoCampo.map((tipo) => (
              <MenuItem key={tipo.id} value={tipo.id}>
                {tipo.nome}
              </MenuItem>
            ))}
          </RHFSelect>
          <RHFSelect
            control={control}
            name="servico"
            label="Serviço"
            errors={errors}
            helperText="Obrigatório."
            disabled={isSubmitting}
          >
            {servicosDoCampo.map((servico) => (
              <MenuItem key={servico.id} value={servico.id}>
                {servico.nome}
              </MenuItem>
            ))}
          </RHFSelect>
          <RHFTextField
            control={control}
            name="descricao"
            label="Descrição"
            errors={errors}
            helperText="Opcional. Diga do que trata o documento e quando usá-lo."
            disabled={isSubmitting}
            multiline
            minRows={3}
          />
          <RHFTextField
            control={control}
            name="autor"
            label="Autor"
            errors={errors}
            helperText="Opcional."
            disabled={isSubmitting}
          />
          <div className="flex flex-col gap-4 sm:flex-row">
            <RHFTextField
              control={control}
              name="inicioVigencia"
              label="Início da vigência"
              errors={errors}
              helperText="Opcional. Use dia/mês/ano."
              disabled={isSubmitting}
            />
            <RHFTextField
              control={control}
              name="fimVigencia"
              label="Fim da vigência"
              errors={errors}
              helperText="Opcional. Use dia/mês/ano."
              disabled={isSubmitting}
            />
          </div>
          <RHFTextField
            control={control}
            name="tags"
            label="Tags"
            errors={errors}
            helperText="Opcional. Separe as tags por vírgula."
            disabled={isSubmitting}
          />
          <RHFCheckBox
            control={control}
            name="ativo"
            label="Documento ativo"
            errors={errors}
            disabled={isSubmitting}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 3, gap: 2 }}>
          <Button type="button" variant="outlined" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="contained" loading={isSubmitting}>
            Salvar documento
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
