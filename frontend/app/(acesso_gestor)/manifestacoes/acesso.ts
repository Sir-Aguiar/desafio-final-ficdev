import { lerToken, removerToken } from "../login/acesso";

export type Situacao =
  | "Aguardando análise"
  | "Aprovado"
  | "Correção pedida"
  | "Reprovado";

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
  veredito: Veredito | null;
  abertoEm: string;
  situacao: Situacao;
};

export type Item = ResumoDoItem & {
  relato: string;
  rotulos: { detalhe: string; indicacao: string };
  vereditoJustificativa: string | null;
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
  return (await chamar("itens")).json();
}

export async function buscarItem(id: string): Promise<Item> {
  return (await chamar(`itens/${encodeURIComponent(id)}`)).json();
}

export async function salvarTexto(
  item: Item,
  texto: string,
): Promise<Item> {
  const corpo = { versao: item.versao, texto };
  return (await chamar(`itens/${item.id}/texto`, "PUT", corpo)).json();
}

export async function decidirItem(
  item: Item,
  dados: {
    decisao: Decisao;
    texto: string;
    justificativa?: string;
    veredito?: Veredito;
  },
): Promise<Item> {
  const corpo = { versao: item.versao, ...dados };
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
