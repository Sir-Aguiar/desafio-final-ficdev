import { isAxiosError } from "axios";
import API from "@/services/API";

const tiposDeOrientacao = ["NORMA", "MANUAL", "PROTOCOLO", "FORMULARIO"] as const;

export const grupos = [
  { id: "orientacao", nome: "Orientações" },
  { id: "comunicado", nome: "Comunicados" },
] as const;

export type Grupo = (typeof grupos)[number]["id"];

const nomesDosTipos: Record<string, string> = {
  NORMA: "Norma",
  MANUAL: "Manual",
  PROTOCOLO: "Protocolo",
  FORMULARIO: "Formulário",
  INFORME: "Informe",
};

export type Informativo = {
  id: string;
  titulo: string;
  tipo: string;
  nomeDoTipo: string;
  grupo: Grupo;
  servicoNome: string;
  autor: string | null;
  inicioVigencia: string | null;
  fimVigencia: string | null;
  ativo: boolean;
  indexado: boolean;
};

const dia = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "UTC",
});

function registro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function texto(valor: unknown) {
  return typeof valor === "string" && valor ? valor : null;
}

function grupoDoTipo(tipo: string): Grupo | null {
  if (tipo === "INFORME") return "comunicado";
  if (tiposDeOrientacao.some((codigo) => codigo === tipo)) return "orientacao";
  return null;
}

function formatarDia(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return dia.format(data);
}

export function textoDaVigencia(inicio: string | null, fim: string | null) {
  if (inicio && fim) return `${formatarDia(inicio)} a ${formatarDia(fim)}`;
  if (inicio) return `A partir de ${formatarDia(inicio)}`;
  if (fim) return `Até ${formatarDia(fim)}`;
  return "Vigência não informada";
}

export function nomeDoGrupo(grupo: Grupo) {
  return grupo === "comunicado" ? "Comunicado" : "Orientação";
}

function informativoDaResposta(valor: unknown): Informativo | null {
  if (!registro(valor) || typeof valor.ativo !== "boolean" || typeof valor.indexado !== "boolean") {
    throw new Error("A resposta não trouxe o informativo esperado.");
  }
  const id = texto(valor.id);
  const titulo = texto(valor.titulo);
  const tipo = texto(valor.tipo);
  const servicoNome = texto(valor.servicoNome);
  const grupo = tipo ? grupoDoTipo(tipo) : null;
  if (!id || !titulo || !tipo || !servicoNome || !grupo) return null;
  return {
    id,
    titulo,
    tipo,
    nomeDoTipo: nomesDosTipos[tipo] ?? tipo,
    grupo,
    servicoNome,
    autor: texto(valor.autor),
    inicioVigencia: texto(valor.inicioVigencia),
    fimVigencia: texto(valor.fimVigencia),
    ativo: valor.ativo,
    indexado: valor.indexado,
  };
}

function falhaDaRede(error: unknown) {
  if (isAxiosError(error) && error.response?.status === 401) {
    return new Error("Sessão inválida. Entre de novo.");
  }
  return new Error("Não foi possível carregar os informativos. Tente de novo.");
}

export async function listarInformativos(): Promise<Informativo[]> {
  const itens: Informativo[] = [];
  let page = 1;
  try {
    for (;;) {
      const resposta = await API.get("/acervo/documentos", {
        params: { page, limit: 100 },
      });
      const corpo: unknown = resposta.data;
      if (
        !registro(corpo) ||
        !Array.isArray(corpo.data) ||
        typeof corpo.totalPages !== "number"
      ) {
        throw new Error("A resposta não trouxe a lista esperada.");
      }
      for (const linha of corpo.data) {
        const informativo = informativoDaResposta(linha);
        if (informativo) itens.push(informativo);
      }
      if (page >= corpo.totalPages) return itens;
      page += 1;
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("A resposta")) throw error;
    throw falhaDaRede(error);
  }
}
