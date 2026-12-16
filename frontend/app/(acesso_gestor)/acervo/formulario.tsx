"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import MenuItem from "@mui/material/MenuItem";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { RHFFileField, RHFRadioGroup, RHFSelect, RHFTextField } from "@/components/rhf";
import {
  listarServicos,
  listarTipos,
  mensagemDaFalha,
  enviarDocumento,
  type OpcaoAcervo,
} from "./acesso";
import {
  documentoSchema,
  modelosEmbedding,
  valoresIniciais,
  type DocumentoForm,
} from "./schemas/documento";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const opcoesDeModelo = modelosEmbedding.map((modelo) => ({
  value: modelo,
  label: modelo,
}));

export function FormularioDocumento() {
  const [tipos, setTipos] = useState<OpcaoAcervo[]>([]);
  const [servicos, setServicos] = useState<OpcaoAcervo[]>([]);
  const [catalogoErro, setCatalogoErro] = useState("");
  const [catalogoCarregando, setCatalogoCarregando] = useState(true);
  const [sucesso, setSucesso] = useState("");
  const [catalogoPedido, setCatalogoPedido] = useState(0);
  const {
    control,
    clearErrors,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DocumentoForm>({
    resolver: zodResolver(documentoSchema),
    defaultValues: valoresIniciais,
    reValidateMode: "onChange",
  });

  useEffect(() => {
    let ativo = true;

    void (async () => {
      setCatalogoCarregando(true);
      setCatalogoErro("");
      try {
        const [tiposRecebidos, servicosRecebidos] = await Promise.all([
          listarTipos(),
          listarServicos(),
        ]);
        if (!ativo) return;
        setTipos(tiposRecebidos);
        setServicos(servicosRecebidos);
      } catch (error) {
        if (!ativo) return;
        setTipos([]);
        setServicos([]);
        setCatalogoErro(mensagemDaFalha(error).message);
      } finally {
        if (ativo) setCatalogoCarregando(false);
      }
    })();

    return () => {
      ativo = false;
    };
  }, [catalogoPedido]);

  const ocupado = isSubmitting;

  async function enviar(dados: DocumentoForm) {
    setSucesso("");
    clearErrors("root");
    try {
      await enviarDocumento(dados);
      setSucesso("Documento enviado para o acervo.");
      reset(valoresIniciais);
    } catch (error) {
      const falha = mensagemDaFalha(error);
      setError("root", { message: falha.message });
      if (falha.campo) setError(falha.campo, { message: falha.message });
    }
  }

  function textoDoTipo() {
    if (catalogoCarregando) return "Carregando tipos.";
    if (!catalogoErro && tipos.length === 0) return "Nenhum tipo cadastrado.";
    return "Obrigatório.";
  }

  function textoDoServico() {
    if (catalogoCarregando) return "Carregando serviços.";
    if (!catalogoErro && servicos.length === 0) return "Nenhum serviço cadastrado.";
    return "Obrigatório.";
  }

  return (
    <div className="flex w-full max-w-[720px] flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-7">Incluir documento</h1>
        <p className="text-base leading-6 text-muted">
          Envie um arquivo do acervo e informe o título, o tipo, o serviço e o
          modelo de embedding.
        </p>
      </header>

      <form className="flex flex-col gap-6" onSubmit={handleSubmit(enviar)} noValidate>
        {errors.root?.message ? (
          <Alert severity="error">{errors.root.message}</Alert>
        ) : null}
        {catalogoErro ? (
          <Alert
            severity="error"
            action={
              <Button
                color="inherit"
                size="small"
                disabled={catalogoCarregando}
                onClick={() => setCatalogoPedido((pedido) => pedido + 1)}
              >
                Tentar de novo
              </Button>
            }
          >
            {catalogoErro}
          </Alert>
        ) : null}
        {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}

        <section className={cartao}>
          <h2 className="text-xl leading-6 font-medium">Arquivo</h2>
          <p className="text-xs leading-4 text-muted">
            PDF, DOCX, CSV, XLSX, TXT ou Markdown, até 25 MB.
          </p>
          <RHFFileField
            control={control}
            name="arquivo"
            label="Escolher arquivo"
            accept=".pdf,.docx,.csv,.xlsx,.txt,.md,.markdown"
            errors={errors}
            disabled={ocupado}
          />
        </section>

        <section className={cartao}>
          <h2 className="text-xl leading-6 font-medium">Dados do documento</h2>
          <RHFTextField
            control={control}
            name="titulo"
            label="Título"
            errors={errors}
            helperText="Obrigatório."
            disabled={ocupado}
          />
          <div className="flex flex-col gap-4 sm:flex-row">
            <RHFSelect
              control={control}
              name="tipo"
              label="Tipo"
              errors={errors}
              helperText={textoDoTipo()}
              disabled={ocupado || catalogoCarregando || tipos.length === 0}
            >
              <MenuItem value="" sx={{ display: "none" }} />
              {tipos.map((tipo) => (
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
              helperText={textoDoServico()}
              disabled={ocupado || catalogoCarregando || servicos.length === 0}
            >
              <MenuItem value="" sx={{ display: "none" }} />
              {servicos.map((servico) => (
                <MenuItem key={servico.id} value={servico.id}>
                  {servico.nome}
                </MenuItem>
              ))}
            </RHFSelect>
          </div>
          <RHFTextField
            control={control}
            name="descricao"
            label="Descrição"
            errors={errors}
            helperText="Opcional."
            disabled={ocupado}
          />
          <RHFTextField
            control={control}
            name="autor"
            label="Autor"
            errors={errors}
            helperText="Opcional."
            disabled={ocupado}
          />
          <div className="flex flex-col gap-4 sm:flex-row">
            <RHFTextField
              control={control}
              name="inicioVigencia"
              label="Início da vigência"
              errors={errors}
              helperText="Opcional. Use dia/mês/ano."
              disabled={ocupado}
            />
            <RHFTextField
              control={control}
              name="fimVigencia"
              label="Fim da vigência"
              errors={errors}
              helperText="Opcional. Use dia/mês/ano."
              disabled={ocupado}
            />
          </div>
          <RHFTextField
            control={control}
            name="tags"
            label="Tags"
            errors={errors}
            helperText="Opcional. Separe as tags por vírgula."
            disabled={ocupado}
          />
        </section>

        <section className={cartao}>
          <h2 id="modelo-embedding" className="text-xl leading-6 font-medium">
            Modelo de embedding
          </h2>
          <p className="text-xs leading-4 text-muted">
            Os dois modelos gravam vetores de 1536 dimensões.
          </p>
          <RHFRadioGroup
            control={control}
            name="modelo"
            errors={errors}
            options={opcoesDeModelo}
            labelId="modelo-embedding"
            disabled={ocupado}
          />
          <p className="text-xs leading-4 text-muted">
            Padrão: text-embedding-3-small. O modelo large também sai em 1536
            dimensões.
          </p>
        </section>

        <div className="flex flex-wrap items-center justify-end gap-4">
          <Button
            type="button"
            variant="outlined"
            disabled={ocupado}
            onClick={() => {
              setSucesso("");
              clearErrors();
              reset(valoresIniciais);
            }}
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            variant="contained"
            loading={isSubmitting}
            disabled={catalogoCarregando}
          >
            Enviar para o acervo
          </Button>
        </div>
      </form>
    </div>
  );
}
