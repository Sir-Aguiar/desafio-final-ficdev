"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Pagination from "@mui/material/Pagination";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { listarServicos, listarTipos, type OpcaoAcervo } from "../consulta/acesso";
import { DocumentoModal } from "../consulta/modal/documento";
import {
  baixarDocumento,
  buscarDocumento,
  listarTrechos,
  mensagemDaFalha,
  type DocumentoListado,
  type PaginaTrechos,
} from "./acesso";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

function quando(valor: string | null) {
  if (!valor) return "Não informada";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return dataHora.format(data);
}

function tamanho(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function FichaDocumento() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const [documento, setDocumento] = useState<DocumentoListado | null>(null);
  const [tipos, setTipos] = useState<OpcaoAcervo[]>([]);
  const [servicos, setServicos] = useState<OpcaoAcervo[]>([]);
  const [trechos, setTrechos] = useState<PaginaTrechos | null>(null);
  const [pagina, setPagina] = useState(1);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(Boolean(id));
  const [editando, setEditando] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    if (!id) return;
    const atual = { cancelado: false };
    Promise.all([
      buscarDocumento(id),
      listarTrechos(id, pagina),
      listarTipos(),
      listarServicos(),
    ])
      .then(([documentoRecebido, trechosRecebidos, tiposRecebidos, servicosRecebidos]) => {
        if (atual.cancelado) return;
        setDocumento(documentoRecebido);
        setTrechos(trechosRecebidos);
        setTipos(tiposRecebidos);
        setServicos(servicosRecebidos);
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
  }, [id, pagina, pedido]);

  async function baixar() {
    if (!documento) return;
    setErro("");
    setBaixando(true);
    try {
      await baixarDocumento(documento.id, documento.nomeArquivo);
    } catch (error) {
      setErro(mensagemDaFalha(error).message);
    } finally {
      setBaixando(false);
    }
  }

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <Link href="/acervo/consulta" className="text-sm font-medium text-primary">
          Voltar para a consulta
        </Link>
        <h1 className="text-2xl leading-8">{documento?.titulo ?? "Documento"}</h1>
        <p className="text-base leading-6 text-muted">
          Veja o que está salvo e os trechos indexados deste arquivo.
        </p>
      </header>

      {!id ? <Alert severity="error">Documento inválido.</Alert> : null}
      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      {carregando && !documento ? <p className="text-base">Carregando documento.</p> : null}

      {documento ? (
        <>
          <section className={cartao}>
            <h2 className="text-xl leading-6 font-medium">O que está salvo</h2>
            <dl className="grid gap-4 sm:grid-cols-2">
              <Item rotulo="Tipo" valor={documento.tipo} />
              <Item rotulo="Serviço" valor={documento.servicoNome} />
              <Item rotulo="Situação" valor={documento.ativo ? "Ativo" : "Inativo"} />
              <Item rotulo="Autor" valor={documento.autor || "Não informado"} />
              <Item rotulo="Descrição" valor={documento.descricao || "Não informada"} />
              <Item rotulo="Vigência" valor={`${quando(documento.inicioVigencia)} até ${quando(documento.fimVigencia)}`} />
              <Item rotulo="Tags" valor={documento.tags.length > 0 ? documento.tags.join(", ") : "Nenhuma"} />
              <Item rotulo="Modelo" valor={documento.modeloEmbedding} />
              <Item rotulo="Arquivo" valor={`${documento.nomeArquivo} · ${tamanho(documento.tamanhoBytes)}`} />
              <Item
                rotulo="Indexação"
                valor={
                  documento.indexado
                    ? documento.trechos === 1
                      ? "1 trecho"
                      : `${documento.trechos} trechos`
                    : "Ainda não indexado"
                }
              />
            </dl>
            <div className="flex flex-wrap justify-end gap-4">
              <Button type="button" variant="outlined" disabled={baixando} onClick={() => setEditando(true)}>
                Editar
              </Button>
              <Button type="button" variant="contained" loading={baixando} onClick={() => void baixar()}>
                Baixar
              </Button>
            </div>
          </section>

          <section className={cartao}>
            <h2 className="text-xl leading-6 font-medium">Trechos</h2>
            {trechos && trechos.data.length === 0 ? (
              <p className="text-base">
                {documento.indexado
                  ? "Nenhum trecho indexado."
                  : "A indexação ainda não terminou. Atualize a página em instantes."}
              </p>
            ) : null}
            {trechos && trechos.data.length > 0 ? (
              <ol className="flex flex-col gap-4">
                {trechos.data.map((trecho) => (
                  <li key={trecho.indice} className="flex flex-col gap-2 border-b border-black/12 pb-4 last:border-b-0">
                    <p className="text-sm text-muted">Trecho {trecho.indice + 1}</p>
                    <p className="text-base leading-6 whitespace-pre-wrap">{trecho.conteudo}</p>
                  </li>
                ))}
              </ol>
            ) : null}
            {trechos ? (
              <div className="flex justify-end">
                <Pagination
                  count={trechos.totalPages}
                  page={Math.min(pagina, trechos.totalPages)}
                  onChange={(_, page) => {
                    setCarregando(true);
                    setPagina(page);
                  }}
                  color="primary"
                  disabled={carregando}
                  getItemAriaLabel={(type, page) => {
                    if (type === "page") return `Página ${page}`;
                    if (type === "next") return "Próxima página";
                    if (type === "previous") return "Página anterior";
                    return "Página";
                  }}
                />
              </div>
            ) : null}
          </section>
        </>
      ) : null}

      {editando && documento ? (
        <DocumentoModal
          documento={documento}
          tipos={tipos}
          servicos={servicos}
          onClose={() => setEditando(false)}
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

function Item({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted">{rotulo}</dt>
      <dd className="text-base">{valor}</dd>
    </div>
  );
}
