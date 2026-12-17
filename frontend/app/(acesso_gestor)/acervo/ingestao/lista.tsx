"use client";

import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Pagination from "@mui/material/Pagination";
import Link from "next/link";
import { useEffect, useState } from "react";
import { formatarDataHora, formatarTamanho } from "../consulta/rotulos";
import {
  listarIngestao,
  listarTrechos,
  mensagemDaFalha,
  reindexarDocumento,
  textoDaOrigem,
  type JobIngestao,
  type PaginaIngestao,
  type PaginaTrechos,
  type SituacaoIngestao,
} from "./acesso";

const cartao =
  "flex w-full flex-col gap-4 rounded-control bg-paper p-6 shadow-[0px_2px_1px_-1px_#00000033,0px_1px_1px_0px_#00000024,0px_1px_3px_0px_#0000001f]";

const filtros: { id: SituacaoIngestao | ""; rotulo: string }[] = [
  { id: "", rotulo: "Todas" },
  { id: "ENFILEIRADO", rotulo: "Na fila" },
  { id: "PROCESSANDO", rotulo: "Em processamento" },
  { id: "INDEXADO", rotulo: "Indexadas" },
  { id: "FALHOU", rotulo: "Com erro" },
];

const rotuloSituacao: Record<SituacaoIngestao, string> = {
  ENFILEIRADO: "Na fila",
  PROCESSANDO: "Em processamento",
  INDEXADO: "Indexado",
  FALHOU: "Erro",
};

const corSituacao: Record<SituacaoIngestao, "default" | "info" | "success" | "error"> = {
  ENFILEIRADO: "default",
  PROCESSANDO: "info",
  INDEXADO: "success",
  FALHOU: "error",
};

export function ListaIngestao() {
  const [situacao, setSituacao] = useState<SituacaoIngestao | "">("");
  const [paginaNumero, setPaginaNumero] = useState(1);
  const [pagina, setPagina] = useState<PaginaIngestao | null>(null);
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [tentando, setTentando] = useState("");
  const [pedido, setPedido] = useState(0);

  const aberta = pagina?.data.some(
    (job) => job.situacao === "ENFILEIRADO" || job.situacao === "PROCESSANDO",
  );

  useEffect(() => {
    const atual = { cancelado: false };
    listarIngestao(paginaNumero, situacao)
      .then((recebida) => {
        if (atual.cancelado) return;
        setPagina(recebida);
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
  }, [paginaNumero, situacao, pedido]);

  useEffect(() => {
    if (!aberta) return;
    const relogio = window.setInterval(() => setPedido((valor) => valor + 1), 8000);
    return () => window.clearInterval(relogio);
  }, [aberta]);

  function escolher(proxima: SituacaoIngestao | "") {
    setSucesso("");
    setCarregando(true);
    setPaginaNumero(1);
    setSituacao(proxima);
  }

  async function tentar(job: JobIngestao) {
    setErro("");
    setSucesso("");
    setTentando(job.id);
    try {
      const resultado = await reindexarDocumento(job.documentoId);
      setSucesso(
        resultado.repetido
          ? "Esta indexação já está em andamento. O índice não foi duplicado."
          : "Nova tentativa enfileirada. O índice anterior permanece até esta terminar.",
      );
      setPedido((valor) => valor + 1);
    } catch (error) {
      setErro(mensagemDaFalha(error).message);
    } finally {
      setTentando("");
    }
  }

  const inicio = pagina && pagina.total > 0 ? (pagina.page - 1) * pagina.limit + 1 : 0;
  const fim = pagina ? Math.min(pagina.page * pagina.limit, pagina.total) : 0;

  return (
    <div className="flex w-full max-w-5xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl leading-8">Ingestão</h1>
        <p className="text-base leading-6 text-muted">
          Cada tentativa mostra a versão, os parâmetros, os trechos e o erro. Uma nova
          tentativa substitui o índice anterior numa única gravação, sem deixar duas cópias.
        </p>
      </header>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
        {filtros.map((filtro) => (
          <Button
            key={filtro.rotulo}
            type="button"
            variant={situacao === filtro.id ? "contained" : "outlined"}
            onClick={() => escolher(filtro.id)}
            aria-pressed={situacao === filtro.id}
          >
            {filtro.rotulo}
          </Button>
        ))}
      </div>

      {erro ? <Alert severity="error">{erro}</Alert> : null}
      {sucesso ? <Alert severity="success">{sucesso}</Alert> : null}
      {carregando && !pagina ? <p className="text-base">Carregando ingestão.</p> : null}

      {pagina && pagina.data.length === 0 ? (
        <p className="text-base">Nenhuma indexação com este filtro.</p>
      ) : null}

      {pagina && pagina.total > 0 ? (
        <p className="text-sm text-muted">
          {inicio}–{fim} de {pagina.total}
        </p>
      ) : null}

      <ol className="flex flex-col gap-4">
        {pagina?.data.map((job) => (
          <li key={job.id}>
            <JobCartao
              job={job}
              tentando={tentando === job.id}
              onTentar={() => void tentar(job)}
            />
          </li>
        ))}
      </ol>

      {pagina && pagina.totalPages > 1 ? (
        <div className="flex justify-end">
          <Pagination
            count={pagina.totalPages}
            page={Math.min(paginaNumero, pagina.totalPages)}
            onChange={(_, page) => {
              setCarregando(true);
              setPaginaNumero(page);
            }}
            color="primary"
            getItemAriaLabel={(type, page) => {
              if (type === "page") return `Página ${page}`;
              if (type === "next") return "Próxima página";
              if (type === "previous") return "Página anterior";
              return "Página";
            }}
          />
        </div>
      ) : null}
    </div>
  );
}

function JobCartao({
  job,
  tentando,
  onTentar,
}: {
  job: JobIngestao;
  tentando: boolean;
  onTentar: () => void;
}) {
  const [trechos, setTrechos] = useState<PaginaTrechos | null>(null);
  const [aberto, setAberto] = useState(false);
  const [erroTrechos, setErroTrechos] = useState("");
  const [carregandoTrechos, setCarregandoTrechos] = useState(false);

  async function alternar() {
    if (aberto) {
      setAberto(false);
      return;
    }
    setAberto(true);
    if (trechos) return;
    setCarregandoTrechos(true);
    setErroTrechos("");
    try {
      setTrechos(await listarTrechos(job.documentoId, 1));
    } catch (error) {
      setErroTrechos(mensagemDaFalha(error).message);
    } finally {
      setCarregandoTrechos(false);
    }
  }

  return (
    <article className={cartao}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl leading-6 font-medium break-words">{job.documentoTitulo}</h2>
            <Chip size="small" label={`Versão ${job.versao}`} />
            <Chip size="small" color={corSituacao[job.situacao]} label={rotuloSituacao[job.situacao]} />
          </div>
          <p className="text-sm text-muted">
            Pedido em {formatarDataHora(job.criadoEm)}
            {job.iniciadoEm ? ` · Início em ${formatarDataHora(job.iniciadoEm)}` : ""}
            {job.concluidoEm ? ` · Fim em ${formatarDataHora(job.concluidoEm)}` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-4">
          <Button type="button" variant="text" component={Link} href={`/acervo/${job.documentoId}`}>
            Abrir documento
          </Button>
          {job.situacao === "FALHOU" && job.documentoAtivo ? (
            <Button type="button" variant="outlined" loading={tentando} onClick={onTentar}>
              Tentar de novo
            </Button>
          ) : null}
        </div>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <Item rotulo="Arquivo" valor={job.parametros.arquivo ?? "Não informado"} />
        <Item rotulo="Modelo" valor={job.parametros.modelo ?? "Não informado"} />
        <Item
          rotulo="Tamanho"
          valor={
            job.parametros.tamanhoBytes === null
              ? "Não informado"
              : formatarTamanho(job.parametros.tamanhoBytes)
          }
        />
        <Item
          rotulo="Trechos"
          valor={job.situacao === "INDEXADO" ? String(job.trechos) : "Ainda não gravados"}
        />
        {job.parametros.tags.length > 0 ? (
          <Item rotulo="Tags" valor={job.parametros.tags.join(", ")} />
        ) : null}
        {job.codigoErro ? <Item rotulo="Código" valor={job.codigoErro} /> : null}
      </dl>

      {job.motivo ? <Alert severity="error">{job.motivo}</Alert> : null}
      {job.situacao === "FALHOU" && !job.documentoAtivo ? (
        <p className="text-sm text-muted">Ative o documento antes de tentar de novo.</p>
      ) : null}

      {job.situacao === "INDEXADO" ? (
        <div className="flex flex-col gap-3">
          <Button type="button" variant="text" onClick={() => void alternar()} aria-expanded={aberto}>
            {aberto ? "Ocultar trechos" : "Ver trechos e origem"}
          </Button>
          {aberto ? (
            <TrechosDoJob
              job={job}
              trechos={trechos}
              carregando={carregandoTrechos}
              erro={erroTrechos}
            />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function TrechosDoJob({
  job,
  trechos,
  carregando,
  erro,
}: {
  job: JobIngestao;
  trechos: PaginaTrechos | null;
  carregando: boolean;
  erro: string;
}) {
  if (erro) return <Alert severity="error">{erro}</Alert>;
  if (carregando || !trechos) return <p className="text-base">Carregando trechos.</p>;
  if (trechos.data.length === 0) return <p className="text-base">Nenhum trecho indexado.</p>;
  const versaoAtual = trechos.data.find((trecho) => trecho.versao)?.versao;
  return (
    <div className="flex flex-col gap-3">
      {versaoAtual && versaoAtual !== job.versao ? (
        <p className="text-sm text-muted">
          Estes trechos são da versão {versaoAtual}, que substituiu esta.
        </p>
      ) : (
        <p className="text-sm text-muted">
          {trechos.total} trechos. A origem indica a página, a linha ou a aba do arquivo.
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {trechos.data.map((trecho) => (
          <li key={trecho.indice} className="flex flex-col gap-1 border-b border-black/12 pb-3 last:border-b-0">
            <p className="text-sm font-medium text-muted">
              Trecho {trecho.indice + 1} · {textoDaOrigem(trecho.origem)}
              {trecho.versao ? ` · versão ${trecho.versao}` : ""}
            </p>
            <p className="line-clamp-3 text-sm leading-6 whitespace-pre-wrap">{trecho.conteudo}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Item({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-sm text-muted">{rotulo}</dt>
      <dd className="text-base break-words">{valor}</dd>
    </div>
  );
}
