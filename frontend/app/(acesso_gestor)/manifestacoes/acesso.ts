import { lerToken, removerToken } from "../login/acesso";
import { corpoDaDecisao } from "./decisao";

export type Situacao =
  "Aguardando análise" | "Aprovado" | "Correção pedida" | "Reprovado";

export type Decisao = "APROVADA" | "CORRECAO_SOLICITADA" | "REPROVADA";

export type Veredito = "VIAVEL" | "NAO_VIAVEL";

export const rotulosDoVeredito: Record<Veredito, string> = {
  VIAVEL: "Viável",
  NAO_VIAVEL: "Não viável",
};

export type ResumoDoItem = {
  id: string;
  protocolo: string;
  fluxo: "solicitacao" | "manifestacao";
  tipo: string;
  municipio: string;
  cenario: string;
  abertoEm: string;
  situacao: Situacao;
  resultadoTriagem: "VIAVEL" | "NAO_VIAVEL" | null;
};

export type Item = ResumoDoItem & {
  dicionario: {
    versao_esquema: number;
    versao: number;
    situacao: string;
    servico_codigo: string;
    gerado_em: string;
    dados_extraidos: Record<string, { valor: string; origem: string } | null>;
    verificacoes: { codigo: string; detalhe: string }[];
    pendencias: { requisito_ou_campo: string; situacao: string; tipo: string }[];
    fontes: { documento_id: string; titulo: string; versao: string; trecho_ref: string }[];
    resultado_proposto: { triagem: Veredito; motivo: string | null } | null;
    minuta_resposta: string | null;
  } | null;
  classificacao: string | null;
  classificacaoSugerida: string | null;
  orgaoSugerido: string | null;
  encaminhamentos: {
    destino: string;
    registradoEm: string;
    simulado: boolean;
  }[];
  historico: { id: string; situacaoNova: string; registradaEm: string }[];
  resultadoTriagem: "VIAVEL" | "NAO_VIAVEL" | null;
  relato: string;
  rotulos: { detalhe: string; indicacao: string };
  justificativaTriagem: string | null;
  medicamento: string | null;
  contatoNome: string | null;
  contatoTelefone: string | null;
  textoResposta: string;
  versao: number;
  decisoes: {
    numero: number;
    decisao: Decisao;
    autor: string | null;
    decididaEm: string;
    justificativa: string | null;
  }[];
};

export class SemSessao extends Error {}

async function chamar(caminho: string, metodo = "GET", corpo?: object) {
  const resposta = await fetch(`/api/node/painel/${caminho}`, {
    method: metodo,
    headers: {
      Authorization: `Bearer ${lerToken()}`,
      ...(corpo ? { "Content-Type": "application/json" } : {}),
    },
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  if (resposta.status === 401) {
    removerToken();
    throw new SemSessao();
  }
  if (!resposta.ok) {
    const falha = (await resposta.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    throw new Error(
      falha?.error?.message ?? "Não foi possível concluir. Tente de novo.",
    );
  }
  return resposta;
}

export async function listarItens(): Promise<ResumoDoItem[]> {
  const itens: ResumoDoItem[] = [];
  let page = 1;
  for (;;) {
    const resposta = await (
      await chamar(`itens?page=${page}&limit=100`)
    ).json();
    itens.push(...resposta.data);
    if (page >= resposta.totalPages) return itens;
    page++;
  }
}

export async function buscarItem(id: string): Promise<Item> {
  return (await chamar(`itens/${encodeURIComponent(id)}`)).json();
}

export async function salvarTexto(item: Item, texto: string): Promise<Item> {
  const corpo = { versao: item.versao, texto };
  return (await chamar(`itens/${item.id}/texto`, "PUT", corpo)).json();
}

export async function decidirItem(
  item: Item,
  dados: {
    decisao: Decisao;
    texto: string;
    justificativa?: string;
    resultadoTriagem?: Veredito;
  },
): Promise<Item> {
  const corpo = corpoDaDecisao(item, dados);
  return (await chamar(`itens/${item.id}/decisao`, "POST", corpo)).json();
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Cuiaba",
});

export function formatarDataHora(iso: string) {
  return dataHora.format(new Date(iso));
}

export async function classificarItem(
  item: Item,
  dados: { classificacao: string; justificativa: string },
): Promise<Item> {
  return (
    await chamar(`itens/${item.id}/classificacao`, "PUT", {
      versao: item.versao,
      ...dados,
    })
  ).json();
}
export async function encaminharItem(
  item: Item,
  dados: { destino: string; justificativa: string },
): Promise<Item> {
  return (
    await chamar(`itens/${item.id}/encaminhamentos`, "POST", {
      versao: item.versao,
      ...dados,
    })
  ).json();
}

export type EstadoDoAnexo =
  | "RECEBIDO"
  | "EM_PROCESSAMENTO"
  | "PROCESSADO"
  | "SEM_TEXTO"
  | "FALHOU"
  | "EVIDENCIA";

export type Anexo = {
  id: string;
  tipo: "IMAGEM" | "AUDIO" | "VIDEO";
  mimeType: string;
  tamanhoBytes: number;
  estado: EstadoDoAnexo;
  textoExtraido: string | null;
  detalhe: string | null;
  recebidoEm: string;
  processadoEm: string | null;
  excluidoEm: string | null;
  motivoExclusao: string | null;
};

export type ResumoDeAnexos = {
  total: number;
  usoDeDiscoPercentual: number;
  alertaDeDisco: boolean;
  bloqueado: boolean;
};

export async function listarAnexos(itemId: string): Promise<Anexo[]> {
  return (await chamar(`itens/${encodeURIComponent(itemId)}/anexos`)).json();
}

export async function resumoDeAnexos(): Promise<ResumoDeAnexos> {
  return (await chamar("anexos/resumo")).json();
}

/** O arquivo exige login: busca com o token e entrega um blob para a tela. */
export async function abrirAnexo(id: string, baixar = false): Promise<Blob> {
  return (
    await chamar(
      `anexos/${encodeURIComponent(id)}/arquivo${baixar ? "?baixar=1" : ""}`,
    )
  ).blob();
}

export async function reprocessarAnexo(id: string): Promise<void> {
  await chamar(`anexos/${encodeURIComponent(id)}/reprocessar`, "POST");
}

export async function apagarAnexo(id: string): Promise<void> {
  await chamar(`anexos/${encodeURIComponent(id)}`, "DELETE");
}
