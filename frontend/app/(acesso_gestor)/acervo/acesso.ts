import { isAxiosError } from "axios";
import API from "@/services/API";
import type { DocumentoForm } from "./schemas/documento";

export class FalhaAcervo extends Error {
  readonly campo?: keyof DocumentoForm;

  constructor(message: string, campo?: keyof DocumentoForm) {
    super(message);
    this.name = "FalhaAcervo";
    this.campo = campo;
  }
}

export type OpcaoAcervo = {
  id: string;
  nome: string;
};

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaAcervo) return error;
  return new FalhaAcervo("Não foi possível concluir. Tente de novo.");
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function opcoesDaResposta(corpo: unknown) {
  const lista = Array.isArray(corpo)
    ? corpo
    : registro(corpo) && Array.isArray(corpo.data)
      ? corpo.data
      : null;

  if (!lista) {
    throw new FalhaAcervo("A resposta não trouxe a lista esperada.");
  }

  return lista.map((item) => {
    if (
      !registro(item) ||
      typeof item.id !== "string" ||
      typeof item.nome !== "string"
    ) {
      throw new FalhaAcervo("A resposta não trouxe a lista esperada.");
    }
    return { id: item.id, nome: item.nome };
  });
}

function mensagemDoCorpo(corpo: unknown) {
  if (registro(corpo)) {
    const erro = corpo.error;
    if (registro(erro) && typeof erro.message === "string" && erro.message) {
      return erro.message;
    }
    if (typeof corpo.message === "string" && corpo.message) {
      return corpo.message;
    }
  }

  return "Não foi possível concluir. Tente de novo.";
}

function falhaDaRede(error: unknown, fallback: string) {
  if (error instanceof FalhaAcervo) return error;
  if (isAxiosError(error) && error.response) {
    return new FalhaAcervo(mensagemDoCorpo(error.response.data));
  }
  return new FalhaAcervo(fallback);
}

async function listar(caminho: string) {
  try {
    const resposta = await API.get(caminho);
    return opcoesDaResposta(resposta.data);
  } catch (error) {
    throw falhaDaRede(
      error,
      "Não foi possível carregar a lista. Tente de novo.",
    );
  }
}

export function listarTipos() {
  return listar("/acervo/tipos");
}

export function listarServicos() {
  return listar("/acervo/servicos");
}

export async function enviarDocumento(dados: DocumentoForm) {
  if (!(dados.arquivo instanceof File)) {
    throw new FalhaAcervo("Escolha um arquivo.", "arquivo");
  }

  const corpo = new FormData();
  corpo.append("arquivo", dados.arquivo);
  corpo.append("titulo", dados.titulo.trim());
  corpo.append("tipo", dados.tipo);
  corpo.append("servico", dados.servico);
  corpo.append("modelo", dados.modelo);
  if (dados.descricao.trim()) corpo.append("descricao", dados.descricao.trim());
  if (dados.autor.trim()) corpo.append("autor", dados.autor.trim());
  if (dados.inicioVigencia.trim()) {
    corpo.append("inicioVigencia", dados.inicioVigencia.trim());
  }
  if (dados.fimVigencia.trim()) {
    corpo.append("fimVigencia", dados.fimVigencia.trim());
  }
  if (dados.tags.trim()) corpo.append("tags", dados.tags.trim());

  try {
    await API.post("/acervo/documentos", corpo);
  } catch (error) {
    throw falhaDaRede(error, "Não foi possível concluir. Tente de novo.");
  }
}
