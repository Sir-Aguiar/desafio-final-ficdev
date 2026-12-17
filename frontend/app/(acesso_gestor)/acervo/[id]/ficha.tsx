"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Pagination from "@mui/material/Pagination";
import Tab from "@mui/material/Tab";
import Tabs from "@mui/material/Tabs";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { listarServicos, listarTipos, type OpcaoAcervo } from "../consulta/acesso";
import { DocumentoModal } from "../consulta/modal/documento";
import {
  formatarDataHora,
  formatarTamanho,
  formatoDoArquivo,
  nomeDe,
  SeloIndexacao,
  SeloSituacao,
  textoDaVigencia,
  textoDosTrechos,
} from "../consulta/rotulos";
import { reindexarDocumento } from "../ingestao/acesso";
import {
  baixarDocumento,
  buscarDocumento,
  listarTrechos,
  mensagemDaFalha,
  textoDaOrigem,
  type DocumentoListado,
  type PaginaTrechos,
} from "./acesso";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

type Aba = "resumo" | "trechos";

export function FichaDocumento() {
  const params = useParams<{ id: string }>();
  const id = typeof params.id === "string" ? params.id : "";
  const [documento, setDocumento] = useState<DocumentoListado | null>(null);
  const [tipos, setTipos] = useState<OpcaoAcervo[]>([]);
  const [servicos, setServicos] = useState<OpcaoAcervo[]>([]);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(Boolean(id));
  const [editando, setEditando] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [indexando, setIndexando] = useState(false);
  const [aba, setAba] = useState<Aba>("resumo");
  const [pedido, setPedido] = useState(0);

  useEffect(() => {
    if (!id) return;
    const atual = { cancelado: false };
    Promise.all([buscarDocumento(id), listarTipos(), listarServicos()])
      .then(([documentoRecebido, tiposRecebidos, servicosRecebidos]) => {
        if (atual.cancelado) return;
        setDocumento(documentoRecebido);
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
  }, [id, pedido]);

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

  async function indexar() {
    if (!documento) return;
    setErro("");
    setSucesso("");
    setIndexando(true);
    try {
      const resultado = await reindexarDocumento(documento.id);
      setSucesso(
        resultado.repetido
          ? "Esta indexação já está em andamento. O índice não foi duplicado."
          : "Nova indexação enfileirada. O índice anterior permanece até esta terminar.",
      );
      setPedido((valor) => valor + 1);
    } catch (error) {
      setErro(mensagemDaFalha(error).message);
    } finally {
      setIndexando(false);
    }
  }

  function editar() {
    setSucesso("");
    setEditando(true);
  }

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <Link href="/acervo/consulta" className="text-sm font-medium text-primary">
        Voltar para a consulta
      </Link>

      {!id ? <Alert severity="error">Documento inválido.</Alert> : null}
      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      {carregando && !documento ? <p className="text-base">Carregando documento.</p> : null}

      {documento ? (
        <>
          <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 flex-col gap-2">
              <h1 className="text-2xl leading-8 break-words">{documento.titulo}</h1>
              <div className="flex flex-wrap gap-2">
                <SeloSituacao ativo={documento.ativo} />
                <SeloIndexacao documento={documento} />
              </div>
              <p className="text-sm leading-5 text-muted">
                {documento.servicoNome} · {nomeDe(tipos, documento.tipo, documento.tipo)}
              </p>
              <p className="text-sm leading-5 text-muted">
                Enviado em {formatarDataHora(documento.criadoEm)}
                {documento.cadastradoPorNome ? ` por ${documento.cadastradoPorNome}` : ""}
                {documento.atualizadoEm !== documento.criadoEm
                  ? ` · Atualizado em ${formatarDataHora(documento.atualizadoEm)}`
                  : ""}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-4">
              <Button
                type="button"
                variant="outlined"
                disabled={!documento.ativo || indexando || baixando}
                loading={indexando}
                onClick={() => void indexar()}
              >
                Indexar de novo
              </Button>
              <Button type="button" variant="outlined" disabled={baixando || indexando} onClick={editar}>
                Editar
              </Button>
              <Button type="button" variant="contained" loading={baixando} onClick={() => void baixar()}>
                Baixar
              </Button>
            </div>
          </header>

          <Tabs
            value={aba}
            onChange={(_, valor: Aba) => setAba(valor)}
            aria-label="Seções do documento"
            sx={{
              borderBottom: 1,
              borderColor: "divider",
              "& .MuiTab-root": { textTransform: "none", fontSize: 15 },
            }}
          >
            <Tab value="resumo" label="Resumo" id="aba-resumo" aria-controls="painel-resumo" />
            <Tab
              value="trechos"
              label={`Trechos (${documento.trechos})`}
              id="aba-trechos"
              aria-controls="painel-trechos"
            />
          </Tabs>

          {aba === "resumo" ? (
            <div
              role="tabpanel"
              id="painel-resumo"
              aria-labelledby="aba-resumo"
              className="flex flex-col gap-6"
            >
              <Resumo documento={documento} onEditar={editar} />
              <ArquivoIndexacao documento={documento} />
            </div>
          ) : (
            <div role="tabpanel" id="painel-trechos" aria-labelledby="aba-trechos">
              <Trechos documento={documento} pedido={pedido} />
            </div>
          )}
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

function Resumo({
  documento,
  onEditar,
}: {
  documento: DocumentoListado;
  onEditar: () => void;
}) {
  const vigencia = textoDaVigencia(documento.inicioVigencia, documento.fimVigencia);
  const ausentes = [
    documento.descricao ? null : "descrição",
    documento.autor ? null : "autor",
    vigencia ? null : "vigência",
    documento.tags.length > 0 ? null : "tags",
  ].filter((item): item is string => item !== null);

  return (
    <section className={cartao} aria-labelledby="titulo-resumo">
      <h2 id="titulo-resumo" className="text-xl leading-6 font-medium">
        Sobre o documento
      </h2>
      {documento.descricao ? (
        <p className="text-base leading-6 whitespace-pre-wrap">{documento.descricao}</p>
      ) : null}
      {documento.autor || vigencia || documento.tags.length > 0 ? (
        <dl className="grid gap-4 sm:grid-cols-2">
          {documento.autor ? <Item rotulo="Autor" valor={documento.autor} /> : null}
          {vigencia ? <Item rotulo="Vigência" valor={vigencia} /> : null}
          {documento.tags.length > 0 ? (
            <div className="flex flex-col gap-1 sm:col-span-2">
              <dt className="text-sm text-muted">Tags</dt>
              <dd className="flex flex-wrap gap-2">
                {documento.tags.map((tag) => (
                  <Chip key={tag} size="small" label={tag} />
                ))}
              </dd>
            </div>
          ) : null}
        </dl>
      ) : null}
      {ausentes.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2 rounded-control bg-canvas px-4 py-2">
          <p className="text-sm leading-5 text-muted">
            Sem {juntar(ausentes)}. Esses dados ajudam a encontrar o documento e a citar a fonte nas
            respostas.
          </p>
          <Button type="button" variant="text" size="small" onClick={onEditar}>
            Completar dados
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function ArquivoIndexacao({ documento }: { documento: DocumentoListado }) {
  return (
    <section className={cartao} aria-labelledby="titulo-arquivo">
      <h2 id="titulo-arquivo" className="text-xl leading-6 font-medium">
        Arquivo e indexação
      </h2>
      <dl className="grid gap-4 sm:grid-cols-3">
        <Item rotulo="Arquivo" valor={documento.nomeArquivo} />
        <Item
          rotulo="Formato e tamanho"
          valor={`${formatoDoArquivo(documento.nomeArquivo)} · ${formatarTamanho(documento.tamanhoBytes)}`}
        />
        <Item
          rotulo="Indexação"
          valor={documento.indexado ? textoDosTrechos(documento.trechos) : "Pendente"}
        />
        <Item rotulo="Modelo de embedding" valor={documento.modeloEmbedding} />
      </dl>
      <Link href="/acervo/ingestao" className="text-sm font-medium text-primary">
        Acompanhar a ingestão
      </Link>
    </section>
  );
}

function Trechos({ documento, pedido }: { documento: DocumentoListado; pedido: number }) {
  const [pagina, setPagina] = useState(1);
  const [trechos, setTrechos] = useState<PaginaTrechos | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const [abertos, setAbertos] = useState<Set<number>>(new Set());

  useEffect(() => {
    const atual = { cancelado: false };
    listarTrechos(documento.id, pagina)
      .then((recebidos) => {
        if (atual.cancelado) return;
        setTrechos(recebidos);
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
  }, [documento.id, pagina, pedido]);

  function alternar(indice: number) {
    setAbertos((atual) => {
      const proximo = new Set(atual);
      if (proximo.has(indice)) proximo.delete(indice);
      else proximo.add(indice);
      return proximo;
    });
  }

  function irPara(page: number) {
    setCarregando(true);
    setAbertos(new Set());
    setPagina(page);
  }

  const paginacao =
    trechos && trechos.totalPages > 1 ? (
      <Pagination
        count={trechos.totalPages}
        page={Math.min(pagina, trechos.totalPages)}
        onChange={(_, page) => irPara(page)}
        color="primary"
        disabled={carregando}
        getItemAriaLabel={(type, page) => {
          if (type === "page") return `Página ${page}`;
          if (type === "next") return "Próxima página";
          if (type === "previous") return "Página anterior";
          return "Página";
        }}
      />
    ) : null;

  const inicio = trechos && trechos.total > 0 ? (trechos.page - 1) * trechos.limit + 1 : 0;
  const fim = trechos ? Math.min(trechos.page * trechos.limit, trechos.total) : 0;
  const todosAbertos = trechos !== null && trechos.data.every((t) => abertos.has(t.indice));

  return (
    <section className={cartao} aria-labelledby="titulo-trechos">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1">
          <h2 id="titulo-trechos" className="text-xl leading-6 font-medium">
            Trechos indexados
          </h2>
          {trechos && trechos.total > 0 ? (
            <p className="text-sm text-muted">
              {inicio}–{fim} de {trechos.total}. São estes trechos que o atendimento consulta para
              responder.
            </p>
          ) : null}
        </div>
        {trechos && trechos.data.length > 0 ? (
          <Button
            type="button"
            variant="text"
            onClick={() =>
              setAbertos(todosAbertos ? new Set() : new Set(trechos.data.map((t) => t.indice)))
            }
          >
            {todosAbertos ? "Recolher todos" : "Expandir todos"}
          </Button>
        ) : null}
      </div>

      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {carregando && !trechos ? <p className="text-base">Carregando trechos.</p> : null}
      {trechos && trechos.data.length === 0 ? (
        <p className="text-base">
          {documento.indexado
            ? "Nenhum trecho indexado."
            : "A indexação ainda não terminou. Atualize a página em instantes."}
        </p>
      ) : null}

      {paginacao ? <div className="flex justify-end">{paginacao}</div> : null}

      {trechos && trechos.data.length > 0 ? (
        <ol className="flex flex-col">
          {trechos.data.map((trecho) => {
            const aberto = abertos.has(trecho.indice);
            const idConteudo = `trecho-${trecho.indice}`;
            return (
              <li
                key={trecho.indice}
                className="flex flex-col gap-2 border-b border-black/12 py-4 first:pt-0 last:border-b-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-medium text-muted">
                    Trecho {trecho.indice + 1}
                    <span className="font-normal">
                      {" "}
                      · {textoDaOrigem(trecho.origem)}
                      {trecho.versao ? ` · versão ${trecho.versao}` : ""}
                      {" "}
                      · {trecho.conteudo.length} caracteres
                    </span>
                  </p>
                  <Button
                    type="button"
                    variant="text"
                    size="small"
                    aria-expanded={aberto}
                    aria-controls={idConteudo}
                    onClick={() => alternar(trecho.indice)}
                  >
                    {aberto ? "Recolher" : "Ler trecho inteiro"}
                  </Button>
                </div>
                <p
                  id={idConteudo}
                  className={`text-sm leading-6 whitespace-pre-wrap text-black/87 ${aberto ? "" : "line-clamp-3"}`}
                >
                  {trecho.conteudo}
                </p>
              </li>
            );
          })}
        </ol>
      ) : null}

      {paginacao ? <div className="flex justify-end">{paginacao}</div> : null}
    </section>
  );
}

function juntar(itens: string[]) {
  if (itens.length <= 1) return itens.join("");
  return `${itens.slice(0, -1).join(", ")} e ${itens[itens.length - 1]}`;
}

function Item({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-muted">{rotulo}</dt>
      <dd className="text-base break-words">{valor}</dd>
    </div>
  );
}
