import { isAxiosError } from "axios";
import API from "@/services/API";
import type { RequisitoForm } from "./schemas/requisito";
import type { ServicoEdicao } from "./schemas/servico";
import type { Acao, CodigoCategoria } from "./schemas/vinculo";

const campos = ["nome", "descricao", "codigo"] as const;

type Campo = (typeof campos)[number];

const categorias = ["ORIENTACOES", "SOLICITACOES", "MANIFESTACOES"] as const;
const acoes = ["ORIENTAR", "CONFERIR", "ABRIR", "ACOMPANHAR"] as const;

export class FalhaFicha extends Error {
  readonly campo?: Campo;

  constructor(message: string, campo?: Campo) {
    super(message);
    this.name = "FalhaFicha";
    this.campo = campo;
  }
}

export type Vinculo = {
  categoriaCodigo: CodigoCategoria;
  ativo: boolean;
  acoesHabilitadas: Acao[];
};

export type ServicoDetalhe = {
  id: string;
  codigo: string;
  nome: string;
  descricao: string;
  ativo: boolean;
  categorias: Vinculo[];
};

export type Requisito = {
  id: string;
  codigo: string;
  nome: string;
  obrigatorio: boolean;
  ativo: boolean;
};

export type PaginaRequisitos = {
  data: Requisito[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaFicha) return error;
  return new FalhaFicha("Não foi possível concluir. Tente de novo.");
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function texto(valor: unknown) {
  return typeof valor === "string" && valor ? valor : null;
}

function ehCampo(valor: unknown): valor is Campo {
  return typeof valor === "string" && campos.some((campo) => campo === valor);
}

function ehCategoria(valor: unknown): valor is CodigoCategoria {
  return typeof valor === "string" && categorias.some((item) => item === valor);
}

function ehAcao(valor: unknown): valor is Acao {
  return typeof valor === "string" && acoes.some((item) => item === valor);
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
    return new FalhaFicha(
      mensagens[0] ?? "Não foi possível concluir. Tente de novo.",
      campo,
    );
  }

  const message =
    mensagemDoEnvelope(corpo) ?? "Não foi possível concluir. Tente de novo.";
  if (status === 409) return new FalhaFicha(message, "codigo");
  return new FalhaFicha(message);
}

function falhaDaRede(error: unknown, fallback: string) {
  if (error instanceof FalhaFicha) return error;
  if (isAxiosError(error) && error.response) {
    return falhaDaResposta(error.response.status, error.response.data);
  }
  return new FalhaFicha(fallback);
}

function vinculoDaResposta(valor: unknown): Vinculo {
  if (
    !registro(valor) ||
    !ehCategoria(valor.categoriaCodigo) ||
    typeof valor.ativo !== "boolean" ||
    !Array.isArray(valor.acoesHabilitadas)
  ) {
    throw new FalhaFicha("A resposta não trouxe o vínculo esperado.");
  }
  const habilitadas = valor.acoesHabilitadas.filter(ehAcao);
  return {
    categoriaCodigo: valor.categoriaCodigo,
    ativo: valor.ativo,
    acoesHabilitadas: habilitadas,
  };
}

function servicoDaResposta(valor: unknown): ServicoDetalhe {
  if (
    !registro(valor) ||
    typeof valor.descricao !== "string" ||
    typeof valor.ativo !== "boolean"
  ) {
    throw new FalhaFicha("A resposta não trouxe o serviço esperado.");
  }
  const id = texto(valor.id);
  const codigo = texto(valor.codigo);
  const nome = texto(valor.nome);
  if (!id || !codigo || !nome) {
    throw new FalhaFicha("A resposta não trouxe o serviço esperado.");
  }
  const categoriasRecebidas = Array.isArray(valor.categorias)
    ? valor.categorias.map(vinculoDaResposta)
    : [];
  return {
    id,
    codigo,
    nome,
    descricao: valor.descricao,
    ativo: valor.ativo,
    categorias: categoriasRecebidas,
  };
}

function requisitoDaResposta(valor: unknown): Requisito {
  if (
    !registro(valor) ||
    typeof valor.obrigatorio !== "boolean" ||
    typeof valor.ativo !== "boolean"
  ) {
    throw new FalhaFicha("A resposta não trouxe o requisito esperado.");
  }
  const id = texto(valor.id);
  const codigo = texto(valor.codigo);
  const nome = texto(valor.nome);
  if (!id || !codigo || !nome) {
    throw new FalhaFicha("A resposta não trouxe o requisito esperado.");
  }
  return {
    id,
    codigo,
    nome,
    obrigatorio: valor.obrigatorio,
    ativo: valor.ativo,
  };
}

export async function buscarServico(id: string) {
  try {
    const resposta = await API.get(`/catalogo/servicos/${id}`);
    return servicoDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível carregar o serviço. Tente de novo.");
  }
}

export async function editarServico(id: string, dados: ServicoEdicao) {
  try {
    const resposta = await API.patch(`/catalogo/servicos/${id}`, {
      nome: dados.nome.trim(),
      descricao: dados.descricao.trim(),
      ativo: dados.ativo,
    });
    return servicoDaResposta({ ...resposta.data, categorias: [] });
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível salvar o serviço. Tente de novo.");
  }
}

export async function configurarVinculo(
  servicoId: string,
  codigo: CodigoCategoria,
  dados: { ativo: boolean; acoes: Acao[] },
) {
  try {
    const resposta = await API.put(
      `/catalogo/servicos/${servicoId}/categorias/${codigo}`,
      dados,
    );
    return vinculoDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível salvar o vínculo. Tente de novo.");
  }
}

export async function listarRequisitos(servicoId: string, page: number) {
  try {
    const resposta = await API.get(`/catalogo/servicos/${servicoId}/requisitos`, {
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
      throw new FalhaFicha("A resposta não trouxe a lista esperada.");
    }
    const pagina: PaginaRequisitos = {
      data: corpo.data.map(requisitoDaResposta),
      total: corpo.total,
      page: corpo.page,
      limit: corpo.limit,
      totalPages: corpo.totalPages,
    };
    return pagina;
  } catch (error) {
    throw falhaDaRede(
      error,
      "Não foi possível carregar os requisitos. Tente de novo.",
    );
  }
}

export async function cadastrarRequisito(servicoId: string, dados: RequisitoForm) {
  try {
    const resposta = await API.post(`/catalogo/servicos/${servicoId}/requisitos`, {
      codigo: dados.codigo.trim(),
      nome: dados.nome.trim(),
      obrigatorio: dados.obrigatorio,
    });
    if (resposta.status !== 201) {
      throw falhaDaResposta(resposta.status, resposta.data);
    }
    return requisitoDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível cadastrar o requisito. Tente de novo.");
  }
}

export async function editarRequisito(
  servicoId: string,
  id: string,
  dados: RequisitoForm,
) {
  try {
    const resposta = await API.patch(
      `/catalogo/servicos/${servicoId}/requisitos/${id}`,
      {
        nome: dados.nome.trim(),
        obrigatorio: dados.obrigatorio,
        ativo: dados.ativo,
      },
    );
    return requisitoDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível salvar o requisito. Tente de novo.");
  }
}
