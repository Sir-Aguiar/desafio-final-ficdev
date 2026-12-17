import { isAxiosError } from "axios";
import API from "@/services/API";
import {
  baixarDocumento,
  documentoDaResposta,
  FalhaConsulta,
  mensagemDaFalha,
  type DocumentoListado,
} from "../consulta/acesso";

export { baixarDocumento, mensagemDaFalha, FalhaConsulta };
export type { DocumentoListado };

export type OrigemTrecho = {
  pagina?: number;
  linha?: number;
  paragrafo?: number;
  tabela?: number;
  aba?: string;
};

export type Trecho = {
  indice: number;
  conteudo: string;
  modeloEmbedding: string;
  criadoEm: string;
  origem: OrigemTrecho | null;
  versao: number | null;
};

export function textoDaOrigem(origem: OrigemTrecho | null) {
  if (!origem) return "Origem não registrada";
  const partes: string[] = [];
  if (origem.aba) partes.push(`Aba ${origem.aba}`);
  if (origem.pagina) partes.push(`Página ${origem.pagina}`);
  if (origem.tabela) partes.push(`Tabela ${origem.tabela}`);
  if (origem.paragrafo) partes.push(`Parágrafo ${origem.paragrafo}`);
  if (origem.linha) partes.push(`Linha ${origem.linha}`);
  return partes.length > 0 ? partes.join(", ") : "Origem não registrada";
}

export type PaginaTrechos = {
  data: Trecho[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

function origemDoItem(valor: unknown): OrigemTrecho | null {
  if (!registro(valor)) return null;
  const origem: OrigemTrecho = {};
  for (const campo of ["pagina", "linha", "paragrafo", "tabela"] as const) {
    const numero = valor[campo];
    if (typeof numero === "number" && Number.isInteger(numero) && numero > 0) {
      origem[campo] = numero;
    }
  }
  if (typeof valor.aba === "string" && valor.aba.trim()) origem.aba = valor.aba.trim();
  return Object.keys(origem).length > 0 ? origem : null;
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function falha(error: unknown, fallback: string) {
  if (error instanceof FalhaConsulta) return error;
  if (isAxiosError(error) && error.response) {
    const corpo = error.response.data;
    if (registro(corpo) && registro(corpo.error) && typeof corpo.error.message === "string") {
      return new FalhaConsulta(corpo.error.message);
    }
  }
  return new FalhaConsulta(fallback);
}

export async function buscarDocumento(id: string) {
  try {
    const resposta = await API.get(`/acervo/documentos/${id}`);
    return documentoDaResposta(resposta.data);
  } catch (error) {
    throw falha(error, "Não foi possível carregar o documento. Tente de novo.");
  }
}

export async function listarTrechos(id: string, page: number) {
  try {
    const resposta = await API.get(`/acervo/documentos/${id}/trechos`, {
      params: { page, limit: 10 },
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
    const data = corpo.data.map((item) => {
      if (
        !registro(item) ||
        typeof item.indice !== "number" ||
        typeof item.conteudo !== "string" ||
        typeof item.modeloEmbedding !== "string" ||
        typeof item.criadoEm !== "string"
      ) {
        throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
      }
      return {
        indice: item.indice,
        conteudo: item.conteudo,
        modeloEmbedding: item.modeloEmbedding,
        criadoEm: item.criadoEm,
        origem: origemDoItem(item.origem),
        versao: typeof item.versao === "number" ? item.versao : null,
      };
    });
    const pagina: PaginaTrechos = {
      data,
      total: corpo.total,
      page: corpo.page,
      limit: corpo.limit,
      totalPages: corpo.totalPages,
    };
    return pagina;
  } catch (error) {
    throw falha(error, "Não foi possível carregar os trechos. Tente de novo.");
  }
}
