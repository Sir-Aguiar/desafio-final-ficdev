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

function enderecoDaApi() {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "");
  return base || null;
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

async function mensagemDaResposta(resposta: Response) {
  try {
    const corpo: unknown = await resposta.json();
    if (registro(corpo)) {
      const erro = corpo.error;
      if (registro(erro) && typeof erro.message === "string" && erro.message) {
        return erro.message;
      }
      if (typeof corpo.message === "string" && corpo.message) {
        return corpo.message;
      }
    }
  } catch {
    return "Não foi possível concluir. Tente de novo.";
  }

  return "Não foi possível concluir. Tente de novo.";
}

async function listar(caminho: string) {
  const base = enderecoDaApi();
  if (!base) {
    throw new FalhaAcervo(
      "Não foi possível carregar a lista. Confira o endereço da API e tente de novo.",
    );
  }

  let resposta: Response;
  try {
    resposta = await fetch(`${base}${caminho}`);
  } catch (error) {
    if (error instanceof FalhaAcervo) throw error;
    throw new FalhaAcervo("Não foi possível carregar a lista. Tente de novo.");
  }

  if (!resposta.ok) {
    throw new FalhaAcervo(await mensagemDaResposta(resposta));
  }

  return opcoesDaResposta(await resposta.json());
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

  const base = enderecoDaApi();
  if (!base) {
    throw new FalhaAcervo(
      "Não foi possível enviar o documento. Confira o endereço da API e tente de novo.",
    );
  }

  let resposta: Response;
  try {
    resposta = await fetch(`${base}/acervo/documentos`, {
      method: "POST",
      body: corpo,
    });
  } catch (error) {
    if (error instanceof FalhaAcervo) throw error;
    throw new FalhaAcervo("Não foi possível concluir. Tente de novo.");
  }

  if (!resposta.ok) {
    throw new FalhaAcervo(await mensagemDaResposta(resposta));
  }
}
