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

export const estados: Record<string, string> = {
  RECEBIDO: "Recebida",
  EM_TRIAGEM: "Em triagem",
  EM_ANALISE: "Em análise",
  EM_REVISAO: "Aguardando revisão",
  AGUARDANDO_COMPLEMENTO: "Aguardando complemento",
  EM_CORRECAO: "Em correção",
  ERRO_PROCESSAMENTO: "Erro de processamento",
  APROVADO: "Aprovada",
  RESPONDIDO: "Respondida",
  ENCERRADO: "Encerrada",
};
export type Fonte = {
  documento_id: string;
  titulo: string;
  versao: string;
  trecho_ref: string;
};
export type ResumoDoItem = {
  estado: string;
  id: string;
  protocolo: string;
  fluxo: "solicitacao" | "manifestacao";
  tipo: string;
  municipio: string;
  cenario: string;
  abertoEm: string;
  situacao: Situacao;
  resultadoTriagem: "VIAVEL" | "NAO_VIAVEL" | null;
  informacoesIncompletas?: boolean;
};

export type Item = ResumoDoItem & {
  preVeredito?: Veredito | null;
  analise?: string | null;
  fontes?: FonteDoPreVeredito[];
  motivosIncompletosTexto?: string[];
  preVereditoPendente?: boolean;
  confirmacao?: ConfirmacaoDoVeredito | null;
  complementos: {
    orientacao: string;
    resposta: string | null;
    data: string | null;
  }[];
  versoes: { numero: number; dicionario: Item["dicionario"] }[];
  dicionario: {
    versao_esquema: number;
    versao: number;
    situacao: string;
    servico_codigo: string;
    gerado_em: string;
    dados_extraidos: Record<string, { valor: string; origem: string } | null>;
    verificacoes: { codigo: string; detalhe: string }[];
    pendencias: {
      requisito_ou_campo: string;
      situacao: string;
      tipo: string;
    }[];
    fontes: Fonte[];
    revisao: {
      decisao: Decisao;
      responsavel: string;
      data: string;
      versao_aprovada: number | null;
      justificativa: string | null;
    } | null;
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

/** Falha HTTP do servidor, com o código para tratar 409 e 422. */
export class ErroApi extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
  ) {
    super(mensagem);
  }
}

export type EsferaDaFonte = "ESTADUAL" | "NACIONAL" | "NAO_INFORMADA";

export type FonteDoPreVeredito = {
  documentoId: string;
  titulo: string;
  esfera: EsferaDaFonte;
};

export type ConfirmacaoDoVeredito = {
  veredito: Veredito;
  analise: string | null;
  justificativa: string | null;
  confirmadoPor: string | null;
  confirmadoEm: string;
};

export type OrigemDaMinuta = "IA" | "GESTOR" | null;

export type VersaoDaMinuta = {
  numero: number;
  autor: string | null;
  origem: OrigemDaMinuta;
  criadaEm: string;
  decisao: string | null;
  publicadaEm: string | null;
  conteudo?: string;
};

export type RespostaDaMinuta = VersaoDaMinuta & { itemVersao: number };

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
      message?: string | string[];
      error?: { message?: string };
    } | null;
    const bruta = falha?.error?.message ?? falha?.message;
    const mensagem = Array.isArray(bruta) ? bruta.join(" ") : bruta;
    throw new ErroApi(
      mensagem || "Não foi possível concluir. Tente de novo.",
      resposta.status,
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

export async function pedirComplemento(
  item: Item,
  orientacao: string,
): Promise<Item> {
  return (
    await chamar(`itens/${item.id}/complemento`, "POST", {
      versao: item.versao,
      orientacao,
    })
  ).json();
}
export async function buscarFontes(
  id: string,
  busca: string,
): Promise<(Fonte & { texto: string })[]> {
  return (
    await chamar(`itens/${id}/fontes?busca=${encodeURIComponent(busca)}`)
  ).json();
}
export async function salvarTexto(
  item: Item,
  texto: string,
  trechos: string[],
): Promise<Item> {
  const corpo = { versao: item.versao, texto, trechos };
  return (await chamar(`itens/${item.id}/texto`, "PUT", corpo)).json();
}

export async function decidirItem(
  item: Item,
  dados: {
    decisao: Decisao;
    trechos: string[];
    texto: string;
    justificativa?: string;
    resultadoTriagem?: Veredito;
  },
): Promise<Item> {
  const corpo = { ...corpoDaDecisao(item, dados), trechos: dados.trechos };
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

const base = (id: string) => `itens/${encodeURIComponent(id)}`;

export async function salvarMinuta(
  item: Pick<Item, "id" | "versao">,
  texto: string,
): Promise<RespostaDaMinuta> {
  return (
    await chamar(`${base(item.id)}/minuta`, "PUT", { versao: item.versao, texto })
  ).json();
}

export async function listarVersoesDaMinuta(id: string): Promise<VersaoDaMinuta[]> {
  return (await chamar(`${base(id)}/minuta/versoes`)).json();
}

export async function buscarVersaoDaMinuta(
  id: string,
  numero: number,
): Promise<VersaoDaMinuta> {
  return (await chamar(`${base(id)}/minuta/versoes/${numero}`)).json();
}

export async function restaurarOriginalDaMinuta(
  item: Pick<Item, "id" | "versao">,
): Promise<RespostaDaMinuta> {
  return (
    await chamar(`${base(item.id)}/minuta/restaurar-original`, "POST", {
      versao: item.versao,
    })
  ).json();
}

export async function confirmarVeredito(
  item: Pick<Item, "id" | "versao">,
  dados: {
    veredito: Veredito;
    analise?: string;
    justificativa?: string;
    frase: string;
  },
): Promise<Item> {
  return (
    await chamar(`${base(item.id)}/veredito/confirmar`, "POST", {
      versao: item.versao,
      ...dados,
    })
  ).json();
}
