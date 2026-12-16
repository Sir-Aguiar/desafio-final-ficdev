import { isAxiosError } from "axios";
import API from "@/services/API";
import type { FiltroForm } from "./schemas/filtro";

export const limiteDaPagina = 10;

export type ConsultaServicos = FiltroForm & {
  search: string;
  page: number;
};

export type ServicoListado = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string;
  ativo: boolean;
  criadoEm: string;
  atualizadoEm: string;
};

export type PaginaServicos = {
  data: ServicoListado[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export class FalhaConsulta extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaConsulta";
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaConsulta) return error;
  return new FalhaConsulta("Não foi possível carregar os serviços. Tente de novo.");
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function mensagemDoCorpo(corpo: unknown) {
  if (!registro(corpo)) return null;
  const erro = corpo.error;
  if (registro(erro) && typeof erro.message === "string" && erro.message) {
    return erro.message;
  }
  if (typeof corpo.message === "string" && corpo.message) return corpo.message;
  return null;
}

function texto(valor: unknown) {
  return typeof valor === "string" && valor ? valor : null;
}

function servicoDaResposta(valor: unknown): ServicoListado {
  if (!registro(valor) || typeof valor.descricao !== "string" || typeof valor.ativo !== "boolean") {
    throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
  }

  const id = texto(valor.id);
  const codigo = texto(valor.codigo);
  const nome = texto(valor.nome);
  const criadoEm = texto(valor.criadoEm);
  const atualizadoEm = texto(valor.atualizadoEm);
  if (!id || !codigo || !nome || !criadoEm || !atualizadoEm) {
    throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
  }

  return {
    id,
    codigo,
    nome,
    descricao: valor.descricao,
    ativo: valor.ativo,
    criadoEm,
    atualizadoEm,
  };
}

function paginaDaResposta(corpo: unknown): PaginaServicos {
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

  return {
    data: corpo.data.map(servicoDaResposta),
    total: corpo.total,
    page: corpo.page,
    limit: corpo.limit,
    totalPages: corpo.totalPages,
  };
}

export async function listarServicos(consulta: ConsultaServicos) {
  try {
    const resposta = await API.get("/catalogo/servicos", {
      params: {
        search: consulta.search || undefined,
        ativo: consulta.ativo || undefined,
        sort: consulta.sort,
        order: consulta.order,
        page: consulta.page,
        limit: limiteDaPagina,
      },
    });
    return paginaDaResposta(resposta.data);
  } catch (error) {
    if (error instanceof FalhaConsulta) throw error;
    if (isAxiosError(error)) {
      throw new FalhaConsulta(
        mensagemDoCorpo(error.response?.data) ??
          "Não foi possível carregar os serviços. Tente de novo.",
      );
    }
    throw new FalhaConsulta("Não foi possível carregar os serviços. Tente de novo.");
  }
}
