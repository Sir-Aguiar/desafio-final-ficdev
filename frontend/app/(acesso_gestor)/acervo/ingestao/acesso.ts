import { isAxiosError } from "axios";
import API from "@/services/API";
import { FalhaConsulta } from "../consulta/acesso";
import {
  listarTrechos,
  textoDaOrigem,
  type PaginaTrechos,
} from "../[id]/acesso";

export { listarTrechos, textoDaOrigem, FalhaConsulta };
export type { PaginaTrechos };

export type SituacaoIngestao = "ENFILEIRADO" | "PROCESSANDO" | "INDEXADO" | "FALHOU";

export type ParametrosIngestao = {
  modelo: string | null;
  arquivo: string | null;
  tamanhoBytes: number | null;
  tags: string[];
};

export type JobIngestao = {
  id: string;
  documentoId: string;
  documentoTitulo: string;
  documentoAtivo: boolean;
  versao: number;
  situacao: SituacaoIngestao;
  parametros: ParametrosIngestao;
  trechos: number;
  codigoErro: string | null;
  motivo: string | null;
  criadoEm: string;
  iniciadoEm: string | null;
  concluidoEm: string | null;
};

export type PaginaIngestao = {
  data: JobIngestao[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type ResultadoReindexacao = {
  repetido: boolean;
  versao: number;
  situacao: SituacaoIngestao;
};

const situacoes = new Set<SituacaoIngestao>([
  "ENFILEIRADO",
  "PROCESSANDO",
  "INDEXADO",
  "FALHOU",
]);

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function texto(valor: unknown) {
  return typeof valor === "string" && valor.trim() ? valor : null;
}

export function mensagemDaFalha(error: unknown, fallback = "Não foi possível concluir a operação. Tente de novo.") {
  if (error instanceof FalhaConsulta) return error;
  if (isAxiosError(error) && error.response) {
    const corpo = error.response.data;
    if (registro(corpo) && registro(corpo.error) && typeof corpo.error.message === "string") {
      return new FalhaConsulta(corpo.error.message);
    }
  }
  return new FalhaConsulta(fallback);
}

function parametrosDe(valor: unknown): ParametrosIngestao {
  if (!registro(valor)) return { modelo: null, arquivo: null, tamanhoBytes: null, tags: [] };
  const tags = Array.isArray(valor.tags)
    ? valor.tags.filter((item): item is string => typeof item === "string")
    : [];
  return {
    modelo: texto(valor.modeloEmbedding),
    arquivo: texto(valor.nomeArquivo),
    tamanhoBytes: typeof valor.tamanhoBytes === "number" ? valor.tamanhoBytes : null,
    tags,
  };
}

function jobDe(valor: unknown): JobIngestao {
  if (
    !registro(valor) ||
    typeof valor.id !== "string" ||
    typeof valor.documentoId !== "string" ||
    typeof valor.documentoTitulo !== "string" ||
    typeof valor.documentoAtivo !== "boolean" ||
    typeof valor.versao !== "number" ||
    typeof valor.situacao !== "string" ||
    !situacoes.has(valor.situacao as SituacaoIngestao) ||
    typeof valor.trechos !== "number" ||
    typeof valor.criadoEm !== "string"
  ) {
    throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
  }
  return {
    id: valor.id,
    documentoId: valor.documentoId,
    documentoTitulo: valor.documentoTitulo,
    documentoAtivo: valor.documentoAtivo,
    versao: valor.versao,
    situacao: valor.situacao as SituacaoIngestao,
    parametros: parametrosDe(valor.parametros),
    trechos: valor.trechos,
    codigoErro: texto(valor.codigoErro),
    motivo: texto(valor.motivo),
    criadoEm: valor.criadoEm,
    iniciadoEm: texto(valor.iniciadoEm),
    concluidoEm: texto(valor.concluidoEm),
  };
}

export async function listarIngestao(page: number, situacao: SituacaoIngestao | "") {
  try {
    const resposta = await API.get("/acervo/ingestao", {
      params: { page, limit: 10, ...(situacao ? { situacao } : {}) },
    });
    const corpo = resposta.data;
    if (
      !registro(corpo) ||
      !Array.isArray(corpo.data) ||
      typeof corpo.total !== "number" ||
      typeof corpo.page !== "number" ||
      typeof corpo.limit !== "number" ||
      typeof corpo.totalPages !== "number"
    ) {
      throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
    }
    const pagina: PaginaIngestao = {
      data: corpo.data.map(jobDe),
      total: corpo.total,
      page: corpo.page,
      limit: corpo.limit,
      totalPages: corpo.totalPages,
    };
    return pagina;
  } catch (error) {
    throw mensagemDaFalha(error, "Não foi possível carregar a ingestão. Tente de novo.");
  }
}

export async function reindexarDocumento(id: string): Promise<ResultadoReindexacao> {
  try {
    const resposta = await API.post(`/acervo/documentos/${id}/reindexar`);
    const corpo = resposta.data;
    if (
      !registro(corpo) ||
      typeof corpo.repetido !== "boolean" ||
      typeof corpo.versao !== "number" ||
      typeof corpo.situacao !== "string" ||
      !situacoes.has(corpo.situacao as SituacaoIngestao)
    ) {
      throw new FalhaConsulta("A resposta não trouxe o resultado da indexação.");
    }
    return {
      repetido: corpo.repetido,
      versao: corpo.versao,
      situacao: corpo.situacao as SituacaoIngestao,
    };
  } catch (error) {
    throw mensagemDaFalha(error, "Não foi possível enfileirar a indexação. Tente de novo.");
  }
}
