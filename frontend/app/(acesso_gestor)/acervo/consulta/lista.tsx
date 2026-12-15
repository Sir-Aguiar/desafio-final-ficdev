"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Pagination from "@mui/material/Pagination";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { RHFTextField } from "@/components/rhf";
import {
  baixarDocumento,
  listarDocumentos,
  listarServicos,
  listarTipos,
  mensagemDaFalha,
  type ConsultaDocumentos,
  type DocumentoListado,
  type OpcaoAcervo,
  type PaginaDocumentos,
} from "./acesso";
import { DocumentoModal } from "./modal/documento";
import { FiltroModal } from "./modal/filtro";
import { filtroInicial, type FiltroForm } from "./schemas/filtro";
import { pesquisaSchema, type PesquisaForm } from "./schemas/pesquisa";

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

function quando(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return dataHora.format(data);
}

function nomeDe(opcoes: OpcaoAcervo[], id: string, ausente: string) {
  return opcoes.find((opcao) => opcao.id === id)?.nome ?? ausente;
}

function resumo(filtro: FiltroForm, servicos: OpcaoAcervo[]) {
  const servico = filtro.servicoId
    ? nomeDe(servicos, filtro.servicoId, "Serviço inativo")
    : "Todos os serviços";
  const situacao =
    filtro.ativo === "true" ? "Ativos" : filtro.ativo === "false" ? "Inativos" : "Todos";
  return `${servico} · ${situacao}`;
}

export function ListaDocumentos() {
  const [consulta, setConsulta] = useState<ConsultaDocumentos>({
    search: "",
    page: 1,
    ...filtroInicial,
  });
  const [pagina, setPagina] = useState<PaginaDocumentos | null>(null);
  const [tipos, setTipos] = useState<OpcaoAcervo[]>([]);
  const [servicos, setServicos] = useState<OpcaoAcervo[]>([]);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [filtroAberto, setFiltroAberto] = useState(false);
  const [editando, setEditando] = useState<DocumentoListado | null>(null);
  const [baixandoId, setBaixandoId] = useState("");
  const [pedido, setPedido] = useState(0);
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<PesquisaForm>({
    resolver: zodResolver(pesquisaSchema),
    defaultValues: { search: "" },
    reValidateMode: "onChange",
  });

  useEffect(() => {
    const atual = { cancelado: false };
    Promise.all([listarTipos(), listarServicos()])
      .then(([tiposRecebidos, servicosRecebidos]) => {
        if (atual.cancelado) return;
        setTipos(tiposRecebidos);
        setServicos(servicosRecebidos);
      })
      .catch((error: unknown) => {
        if (!atual.cancelado) setErro(mensagemDaFalha(error).message);
      });
    return () => {
      atual.cancelado = true;
    };
  }, []);

  useEffect(() => {
    const atual = { cancelado: false };
    listarDocumentos(consulta)
      .then((documentos) => {
        if (atual.cancelado) return;
        setPagina(documentos);
        setErro("");
      })
      .catch((error: unknown) => {
        if (!atual.cancelado) setErro(mensagemDaFalha(error).message);
      })
      .finally(() => {
        if (!atual.cancelado) setCarregando(false);
      });
    return () => {
      atual.cancelado = true;
    };
  }, [consulta, pedido]);

  function pesquisar(dados: PesquisaForm) {
    setSucesso("");
    setCarregando(true);
    setConsulta((atual) => ({ ...atual, search: dados.search, page: 1 }));
  }

  function aplicarFiltro(valores: FiltroForm) {
    setSucesso("");
    setCarregando(true);
    setConsulta((atual) => ({ ...atual, ...valores, page: 1 }));
  }

  async function baixar(documento: DocumentoListado) {
    setSucesso("");
    setErro("");
    setBaixandoId(documento.id);
    try {
      await baixarDocumento(documento.id, documento.nomeArquivo);
    } catch (error) {
      setErro(mensagemDaFalha(error).message);
    } finally {
      setBaixandoId("");
    }
  }

  const inicio = pagina && pagina.total > 0 ? (pagina.page - 1) * pagina.limit + 1 : 0;
  const fim = pagina ? Math.min(pagina.page * pagina.limit, pagina.total) : 0;
  const ocupado = carregando || baixandoId !== "";

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Consultar acervo</h1>
        <p className="text-base leading-6 text-muted">
          Veja os documentos enviados, baixe o arquivo e atualize os metadados.
        </p>
      </header>

      <form
        className="flex flex-col gap-4 sm:flex-row sm:items-start"
        onSubmit={handleSubmit(pesquisar)}
        noValidate
      >
        <RHFTextField
          control={control}
          name="search"
          label="Pesquisar"
          errors={errors}
          helperText="Título, arquivo ou tag. Deixe vazio para ver todos."
          disabled={ocupado}
        />
        <div className="flex shrink-0 flex-wrap gap-4 sm:pt-2">
          <Button
            type="button"
            variant="outlined"
            disabled={ocupado}
            onClick={() => setFiltroAberto(true)}
          >
            Filtrar
          </Button>
          <Button type="submit" variant="contained" loading={carregando}>
            Pesquisar
          </Button>
        </div>
      </form>

      <p className="text-sm leading-5 text-muted">{resumo(consulta, servicos)}</p>

      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      {carregando && !pagina ? <p className="text-base">Carregando acervo.</p> : null}
      {pagina && pagina.data.length === 0 ? (
        <p className="text-base">Nenhum documento encontrado.</p>
      ) : null}

      {pagina && pagina.data.length > 0 ? (
        <div className="overflow-x-auto rounded-control bg-paper shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]">
          <table className="w-full min-w-[960px] border-collapse text-left">
            <caption className="sr-only">Documentos do acervo</caption>
            <thead>
              <tr className="border-b border-black/12 text-sm text-muted">
                <th scope="col" className="px-4 py-3 font-medium">Título</th>
                <th scope="col" className="px-4 py-3 font-medium">Tipo</th>
                <th scope="col" className="px-4 py-3 font-medium">Serviço</th>
                <th scope="col" className="px-4 py-3 font-medium">Arquivo</th>
                <th scope="col" className="px-4 py-3 font-medium">Modelo</th>
                <th scope="col" className="px-4 py-3 font-medium">Indexação</th>
                <th scope="col" className="px-4 py-3 font-medium">Situação</th>
                <th scope="col" className="px-4 py-3 font-medium">Atualizado</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Ações</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagina.data.map((documento) => (
                <tr key={documento.id} className="border-b border-black/12 last:border-b-0">
                  <td className="px-4 py-3 align-top">{documento.titulo}</td>
                  <td className="px-4 py-3 align-top">
                    {nomeDe(tipos, documento.tipo, documento.tipo)}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {documento.servicoNome || "Serviço inativo"}
                  </td>
                  <td className="px-4 py-3 align-top">{documento.nomeArquivo}</td>
                  <td className="px-4 py-3 align-top">{documento.modeloEmbedding}</td>
                  <td className="px-4 py-3 align-top">
                    {documento.indexado
                      ? documento.trechos === 1
                        ? "1 trecho"
                        : `${documento.trechos} trechos`
                      : "Ainda não indexado"}
                  </td>
                  <td className="px-4 py-3 align-top">
                    {documento.ativo ? "Ativo" : "Inativo"}
                  </td>
                  <td className="px-4 py-3 align-top whitespace-nowrap">
                    {quando(documento.atualizadoEm)}
                  </td>
                  <td className="px-4 py-3 align-top text-right whitespace-nowrap">
                    <Button
                      type="button"
                      variant="text"
                      disabled={ocupado}
                      loading={baixandoId === documento.id}
                      onClick={() => void baixar(documento)}
                    >
                      Baixar
                    </Button>
                    <Button
                      type="button"
                      variant="text"
                      disabled={ocupado}
                      onClick={() => {
                        setSucesso("");
                        setEditando(documento);
                      }}
                    >
                      Editar
                    </Button>
                    <Link
                      href={`/acervo/${documento.id}`}
                      className="ml-2 inline-flex h-9 items-center font-medium text-primary"
                    >
                      Abrir
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {pagina ? (
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted">
            {pagina.total === 1
              ? "1 documento"
              : pagina.total === 0
                ? "0 documentos"
                : `${inicio}–${fim} de ${pagina.total} documentos`}
          </p>
          <Pagination
            count={pagina.totalPages}
            page={Math.min(consulta.page, pagina.totalPages)}
            onChange={(_, page) => {
              setCarregando(true);
              setConsulta((atual) => ({ ...atual, page }));
            }}
            color="primary"
            disabled={carregando}
            getItemAriaLabel={(type, page) => {
              if (type === "page") return `Página ${page}`;
              if (type === "next") return "Próxima página";
              if (type === "previous") return "Página anterior";
              if (type === "first") return "Primeira página";
              return "Última página";
            }}
          />
        </div>
      ) : null}

      {filtroAberto ? (
        <FiltroModal
          valores={consulta}
          servicos={servicos}
          onClose={() => setFiltroAberto(false)}
          onAplicar={aplicarFiltro}
        />
      ) : null}
      {editando ? (
        <DocumentoModal
          documento={editando}
          tipos={tipos}
          servicos={servicos}
          onClose={() => setEditando(null)}
          onSalvo={() => {
            setSucesso("Documento atualizado.");
            setCarregando(true);
            setPedido((valor) => valor + 1);
          }}
        />
      ) : null}
    </div>
  );
}
