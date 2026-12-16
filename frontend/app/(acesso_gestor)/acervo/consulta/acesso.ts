import { isAxiosError } from "axios";
import API from "@/services/API";
import type { DocumentoEdicao } from "./schemas/documento";
import type { FiltroForm } from "./schemas/filtro";

const campos = [
  "titulo",
  "tipo",
  "servico",
  "descricao",
  "autor",
  "inicioVigencia",
  "fimVigencia",
  "tags",
] as const;

type Campo = (typeof campos)[number];

export class FalhaConsulta extends Error {
  readonly campo?: Campo;

  constructor(message: string, campo?: Campo) {
    super(message);
    this.name = "FalhaConsulta";
    this.campo = campo;
  }
}

export type OpcaoAcervo = {
  id: string;
  nome: string;
};

export type DocumentoListado = {
  id: string;
  titulo: string;
  tipo: string;
  servicoId: string;
  servicoNome: string;
  cadastradoPorNome: string | null;
  descricao: string | null;
  autor: string | null;
  inicioVigencia: string | null;
  fimVigencia: string | null;
  tags: string[];
  modeloEmbedding: string;
  nomeArquivo: string;
  mimeType: string;
  tamanhoBytes: number;
  ativo: boolean;
  trechos: number;
  indexado: boolean;
  criadoEm: string;
  atualizadoEm: string;
};

export type ConsultaDocumentos = FiltroForm & {
  search: string;
  page: number;
};

export type PaginaDocumentos = {
  data: DocumentoListado[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export const limiteDaPagina = 10;

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaConsulta) return error;
  return new FalhaConsulta("Não foi possível concluir. Tente de novo.");
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function texto(valor: unknown) {
  return typeof valor === "string" && valor ? valor : null;
}

function textoOuNulo(valor: unknown) {
  if (valor === null) return null;
  return typeof valor === "string" ? valor : null;
}

function ehCampo(valor: unknown): valor is Campo {
  return typeof valor === "string" && campos.some((campo) => campo === valor);
}

function mensagemDoEnvelope(corpo: unknown) {
  if (!registro(corpo)) return null;
  const erro = corpo.error;
  if (registro(erro) && typeof erro.message === "string" && erro.message) {
    return erro.message;
  }
  if (typeof corpo.message === "string" && corpo.message) return corpo.message;
  return null;
}

function falhaDaResposta(status: number, corpo: unknown) {
  if (status === 400 && registro(corpo) && Array.isArray(corpo.errors)) {
    const mensagens: string[] = [];
    let campo: Campo | undefined;
    for (const issue of corpo.errors) {
      if (!registro(issue) || typeof issue.message !== "string" || !issue.message) {
        continue;
      }
      mensagens.push(issue.message);
      const caminho = Array.isArray(issue.path) ? issue.path[0] : undefined;
      if (!campo && ehCampo(caminho)) campo = caminho;
    }
    return new FalhaConsulta(
      mensagens[0] ?? "Não foi possível concluir. Tente de novo.",
      campo,
    );
  }

  return new FalhaConsulta(
    mensagemDoEnvelope(corpo) ?? "Não foi possível concluir. Tente de novo.",
  );
}

function falhaDaRede(error: unknown, fallback: string) {
  if (error instanceof FalhaConsulta) return error;
  if (isAxiosError(error) && error.response) {
    return falhaDaResposta(error.response.status, error.response.data);
  }
  return new FalhaConsulta(fallback);
}

function opcoesDaResposta(corpo: unknown) {
  const lista = Array.isArray(corpo)
    ? corpo
    : registro(corpo) && Array.isArray(corpo.data)
      ? corpo.data
      : null;
  if (!lista) throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
  return lista.map((item) => {
    if (
      !registro(item) ||
      typeof item.id !== "string" ||
      typeof item.nome !== "string"
    ) {
      throw new FalhaConsulta("A resposta não trouxe a lista esperada.");
    }
    return { id: item.id, nome: item.nome };
  });
}

export function documentoDaResposta(valor: unknown): DocumentoListado {
  if (!registro(valor) || typeof valor.ativo !== "boolean" || !Array.isArray(valor.tags)) {
    throw new FalhaConsulta("A resposta não trouxe o documento esperado.");
  }
  const id = texto(valor.id);
  const titulo = texto(valor.titulo);
  const tipo = texto(valor.tipo);
  const servicoId = texto(valor.servicoId);
  const nomeArquivo = texto(valor.nomeArquivo);
  if (!id || !titulo || !tipo || !servicoId || !nomeArquivo) {
    throw new FalhaConsulta("A resposta não trouxe o documento esperado.");
  }
  const servicoNome = texto(valor.servicoNome);
  const modeloEmbedding = texto(valor.modeloEmbedding);
  const mimeType = texto(valor.mimeType);
  const criadoEm = texto(valor.criadoEm);
  const atualizadoEm = texto(valor.atualizadoEm);
  if (
    !servicoNome ||
    !modeloEmbedding ||
    !mimeType ||
    !criadoEm ||
    !atualizadoEm ||
    typeof valor.tamanhoBytes !== "number" ||
    typeof valor.trechos !== "number" ||
    typeof valor.indexado !== "boolean"
  ) {
    throw new FalhaConsulta("A resposta não trouxe o documento esperado.");
  }
  const tags = valor.tags.filter((item): item is string => typeof item === "string");
  return {
    id,
    titulo,
    tipo,
    servicoId,
    servicoNome,
    cadastradoPorNome: texto(valor.cadastradoPorNome),
    descricao: textoOuNulo(valor.descricao),
    autor: textoOuNulo(valor.autor),
    inicioVigencia: textoOuNulo(valor.inicioVigencia),
    fimVigencia: textoOuNulo(valor.fimVigencia),
    tags,
    modeloEmbedding,
    nomeArquivo,
    mimeType,
    tamanhoBytes: valor.tamanhoBytes,
    ativo: valor.ativo,
    trechos: valor.trechos,
    indexado: valor.indexado,
    criadoEm,
    atualizadoEm,
  };
}

export async function listarTipos() {
  try {
    const resposta = await API.get("/acervo/tipos");
    return opcoesDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível carregar os tipos. Tente de novo.");
  }
}

export async function listarServicos() {
  try {
    const resposta = await API.get("/acervo/servicos");
    return opcoesDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível carregar os serviços. Tente de novo.");
  }
}

export async function listarDocumentos(consulta: ConsultaDocumentos) {
  try {
    const resposta = await API.get("/acervo/documentos", {
      params: {
        page: consulta.page,
        limit: limiteDaPagina,
        search: consulta.search || undefined,
        servicoId: consulta.servicoId || undefined,
        ativo: consulta.ativo || undefined,
      },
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
    const pagina: PaginaDocumentos = {
      data: corpo.data.map(documentoDaResposta),
      total: corpo.total,
      page: corpo.page,
      limit: corpo.limit,
      totalPages: corpo.totalPages,
    };
    return pagina;
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível carregar o acervo. Tente de novo.");
  }
}

export async function editarDocumento(id: string, dados: DocumentoEdicao) {
  try {
    const resposta = await API.patch(`/acervo/documentos/${id}`, {
      titulo: dados.titulo.trim(),
      tipo: dados.tipo,
      servico: dados.servico,
      descricao: dados.descricao.trim(),
      autor: dados.autor.trim(),
      inicioVigencia: dados.inicioVigencia.trim(),
      fimVigencia: dados.fimVigencia.trim(),
      tags: dados.tags.trim(),
      ativo: dados.ativo,
    });
    if (resposta.status >= 400) {
      throw falhaDaResposta(resposta.status, resposta.data);
    }
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível salvar o documento. Tente de novo.");
  }
}

export async function baixarDocumento(id: string, nome: string) {
  try {
    const resposta = await API.get<Blob>(`/acervo/documentos/${id}/arquivo`, {
      responseType: "blob",
    });
    const tipo = String(resposta.headers["content-type"] ?? "");
    if (tipo.includes("application/json")) {
      throw falhaDaResposta(resposta.status, JSON.parse(await resposta.data.text()));
    }
    const url = URL.createObjectURL(resposta.data);
    const ancora = document.createElement("a");
    ancora.href = url;
    ancora.download = nome;
    document.body.append(ancora);
    ancora.click();
    ancora.remove();
    URL.revokeObjectURL(url);
  } catch (error) {
    if (error instanceof FalhaConsulta) throw error;
    if (isAxiosError(error) && error.response?.data instanceof Blob) {
      const texto = await error.response.data.text();
      let corpo: unknown = texto;
      try {
        corpo = JSON.parse(texto);
      } catch {
        corpo = texto;
      }
      throw falhaDaResposta(error.response.status, corpo);
    }
    throw falhaDaRede(error, "Não foi possível baixar o arquivo. Tente de novo.");
  }
}
