// Contrato da API persistente do painel.

import type { DecisaoForm } from "./schemas/decisao";
import type { GerarForm } from "./schemas/gerar";

export type SituacaoRelatorio =
  "AGUARDANDO_REVISAO" | "EM_CORRECAO" | "APROVADO" | "REPROVADO";

export type TipoDecisao = "APROVADO" | "CORRECAO" | "REPROVADO";

export type CodigoCategoria = "ORIENTACOES" | "SOLICITACOES" | "MANIFESTACOES";

// Formato do pacote de indicadores da minuta gerencial (docs/indicadores.md, seção 7).
export type Indicador = {
  id: string;
  nome: string;
  tipo: "fluxo" | "estoque";
  valor: number | null;
  unidade: string;
  n: number | null;
  denominador: string;
};

export type VersaoMinuta = {
  versao: number;
  texto: string;
  criadaEm: string;
  autor: string;
  origem: "GERADA" | "EDITADA";
};

export type DecisaoRevisao = {
  id: string;
  versao: number;
  decisao: TipoDecisao;
  revisor: string;
  decididaEm: string;
  justificativa: string | null;
};

export type Relatorio = {
  id: string;
  periodo: { inicio: string; fim: string };
  filtros: {
    categoria?: CodigoCategoria | null;
    categorias?: string[];
    situacoes?: string[];
  };
  versaoIndicadores?: string;
  versaoDados: { extraidoEm: string; ultimoEventoEm: string | null };
  geradoEm: string;
  situacao: SituacaoRelatorio;
  indicadores: Indicador[];
  fontes: { documentoId: string; versao: string }[];
  limitacoes: string[];
  versoes: VersaoMinuta[];
  decisoes: DecisaoRevisao[];
};

export type ResumoRelatorio = Pick<
  Relatorio,
  "id" | "periodo" | "filtros" | "geradoEm" | "situacao"
> & { versaoAtual: number };

export class FalhaRelatorio extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaRelatorio";
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaRelatorio) return error;
  // Falha inesperada: registra a causa no console para diagnóstico.

  return new FalhaRelatorio("Não foi possível concluir. Tente de novo.");
}

async function api(
  caminho: string,
  method = "GET",
  body?: object,
  pdf = false,
) {
  const { lerToken, removerToken } = await import("../../login/acesso");
  const r = await fetch(`/api/node/painel/${caminho}`, {
    method,
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${lerToken()}`,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) {
    removerToken();
    window.location.assign(new URL("/login", window.location.origin).href);
    throw new FalhaRelatorio("Sessao expirada.");
  }
  if (!r.ok) {
    const e = await r.json().catch(() => null);
    throw new FalhaRelatorio(
      e?.error?.message ?? "Falha ao consultar relatorios.",
    );
  }
  return pdf ? r.blob() : r.json();
}
export function nomeDaCategoria(f: Relatorio["filtros"]) {
  return f.categorias?.join(", ") || f.categoria || "Todas as categorias";
}
export function obterPdf(id: string, previa: boolean): Promise<Blob> {
  return api(
    "relatorios/" + id + "/pdf" + (previa ? "?previa=1" : ""),
    "GET",
    undefined,
    true,
  );
}
export async function listarRelatorios(
  situacao: SituacaoRelatorio | null,
): Promise<ResumoRelatorio[]> {
  return api(`relatorios${situacao ? `?situacao=${situacao}` : ""}`);
}
export async function obterRelatorio(id: string): Promise<Relatorio> {
  return api(`relatorios/${id}`);
}
export async function gerarMinuta(
  dados: GerarForm,
  anterior?: Relatorio,
): Promise<string> {
  const r = await api("relatorios/gerar", "POST", {
    ...dados,
    relatorioId: anterior?.id,
    versaoEsperada: anterior?.versoes.at(-1)?.versao,
  });
  return r.id;
}
export async function salvarVersao(
  id: string,
  versao: number,
  texto: string,
): Promise<Relatorio> {
  return api(`relatorios/${id}/texto`, "PUT", { versao, texto });
}
export async function decidir(
  id: string,
  versao: number,
  dados: DecisaoForm,
): Promise<Relatorio> {
  return api(`relatorios/${id}/decisao`, "POST", { versao, ...dados });
}
