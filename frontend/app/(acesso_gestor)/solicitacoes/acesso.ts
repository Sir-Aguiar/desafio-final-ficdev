import { lerToken, removerToken } from "../login/acesso";

export const categorias = [
  "Medicamento de alto custo",
  "Consulta especializada",
  "Exame",
  "Tratamento Fora do Domicílio",
  "Transplante",
] as const;

export const situacoes = [
  "Aguardando análise",
  "Aprovado",
  "Correção pedida",
  "Reprovado",
] as const;

export type Situacao = (typeof situacoes)[number];

export type ResumoDaSolicitacao = {
  id: string;
  protocolo: string;
  cenario: string;
  tipo: string;
  municipio: string;
  abertoEm: string;
  situacao: Situacao;
  estado?: string;
  resultadoTriagem: "VIAVEL" | "NAO_VIAVEL" | null;
  informacoesIncompletas: boolean;
};

export class SemSessao extends Error {}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Cuiaba",
});

export function formatarDataHora(iso: string) {
  return dataHora.format(new Date(iso));
}

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function texto(valor: unknown) {
  return typeof valor === "string" ? valor : "";
}

function ehSituacao(valor: string): valor is Situacao {
  return situacoes.some((situacao) => situacao === valor);
}

function resumoDaResposta(valor: unknown): ResumoDaSolicitacao {
  if (!registro(valor)) {
    throw new Error("A resposta não trouxe a solicitação esperada.");
  }
  const id = texto(valor.id);
  const protocolo = texto(valor.protocolo) || "Sem protocolo";
  const cenario = texto(valor.cenario);
  const tipo = texto(valor.tipo);
  const municipio = texto(valor.municipio);
  const abertoEm = texto(valor.abertoEm);
  const situacao = texto(valor.situacao);
  if (!id || !cenario || !abertoEm || !ehSituacao(situacao) || valor.fluxo !== "solicitacao") {
    throw new Error("A resposta não trouxe a solicitação esperada.");
  }
  const estado = texto(valor.estado) || undefined;
  const resultadoTriagem =
    valor.resultadoTriagem === "VIAVEL" || valor.resultadoTriagem === "NAO_VIAVEL"
      ? valor.resultadoTriagem
      : null;
  const informacoesIncompletas = valor.informacoesIncompletas === true;
  return { id, protocolo, cenario, tipo, municipio, abertoEm, situacao, estado, resultadoTriagem, informacoesIncompletas };
}

async function chamar(caminho: string) {
  const resposta = await fetch(`/api/node/painel/${caminho}`, {
    headers: { Authorization: `Bearer ${lerToken()}` },
    cache: "no-store",
  });
  if (resposta.status === 401) {
    removerToken();
    throw new SemSessao();
  }
  if (!resposta.ok) {
    throw new Error("Não foi possível carregar as solicitações. Tente de novo.");
  }
  return resposta.json() as Promise<unknown>;
}

export async function listarSolicitacoes(): Promise<ResumoDaSolicitacao[]> {
  const itens: ResumoDaSolicitacao[] = [];
  let page = 1;
  for (;;) {
    const corpo = await chamar(
      `itens?page=${page}&limit=100&fluxo=solicitacao`,
    );
    if (
      !registro(corpo) ||
      !Array.isArray(corpo.data) ||
      typeof corpo.totalPages !== "number"
    ) {
      throw new Error("A resposta não trouxe a lista esperada.");
    }
    itens.push(...corpo.data.map(resumoDaResposta));
    if (page >= corpo.totalPages) return itens;
    page += 1;
  }
}
