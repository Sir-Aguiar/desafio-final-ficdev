"use client";

import Chip from "@mui/material/Chip";
import type {
  DecisaoResposta,
  Evento,
  Modalidade,
  Origem,
  Situacao,
  TipoManifestacao,
  TipoPendencia,
} from "./acesso";

export const rotulosDaSituacao: Record<Situacao, string> = {
  RECEBIDO: "Recebida",
  EM_TRIAGEM: "Em triagem",
  EM_ANALISE: "Em análise",
  AGUARDANDO_COMPLEMENTO: "Aguardando complementação",
  ERRO_PROCESSAMENTO: "Erro de processamento",
  EM_REVISAO: "Aguardando revisão",
  EM_CORRECAO: "Em correção",
  APROVADO: "Aprovada",
  RESPONDIDO: "Respondida",
  ENCERRADO: "Encerrada",
};

// Ordem do fluxo, usada no filtro.
export const situacoesEmOrdem: Situacao[] = [
  "RECEBIDO",
  "EM_TRIAGEM",
  "EM_ANALISE",
  "AGUARDANDO_COMPLEMENTO",
  "ERRO_PROCESSAMENTO",
  "EM_REVISAO",
  "EM_CORRECAO",
  "APROVADO",
  "RESPONDIDO",
  "ENCERRADO",
];

const coresDaSituacao = {
  RECEBIDO: "default",
  EM_TRIAGEM: "warning",
  EM_ANALISE: "info",
  AGUARDANDO_COMPLEMENTO: "default",
  ERRO_PROCESSAMENTO: "error",
  EM_REVISAO: "warning",
  EM_CORRECAO: "info",
  APROVADO: "success",
  RESPONDIDO: "success",
  ENCERRADO: "default",
} as const satisfies Record<Situacao, string>;

export const rotulosDaModalidade: Record<Modalidade, string> = {
  IDENTIFICADA: "Identificada",
  SIGILOSA: "Sigilosa",
  ANONIMA: "Anônima",
};

export const rotulosDoTipo: Record<TipoManifestacao, string> = {
  RECLAMACAO: "Reclamação",
  DENUNCIA: "Denúncia",
  SUGESTAO: "Sugestão",
  ELOGIO: "Elogio",
  SOLICITACAO: "Solicitação de providências",
};

export const rotulosDoEvento: Record<Evento, string> = {
  ABERTURA: "Registro",
  MUDANCA_SITUACAO: "Mudança de situação",
  TRANSFERENCIA: "Encaminhamento",
  REABERTURA: "Reabertura",
};

export const rotulosDaOrigem: Record<Origem, string> = {
  CHATBOT: "Atendimento virtual",
  PORTAL: "Portal",
  SERVIDOR: "Servidor",
  SISTEMA: "Sistema",
};

export const rotulosDaPendencia: Record<TipoPendencia, string> = {
  DOCUMENTO_AUSENTE: "Documento ausente",
  DOCUMENTO_ILEGIVEL: "Documento ilegível",
  DOCUMENTO_INVALIDO: "Documento inválido",
  DADO_AUSENTE: "Informação ausente",
  DADO_INCONSISTENTE: "Informação inconsistente",
};

export const rotulosDaDecisao: Record<DecisaoResposta, string> = {
  APROVADA: "Aprovada",
  REPROVADA: "Reprovada",
  CORRECAO_SOLICITADA: "Correção solicitada",
};

export function ChipSituacao({ situacao }: { situacao: Situacao }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={coresDaSituacao[situacao]}
      label={rotulosDaSituacao[situacao]}
    />
  );
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Cuiaba",
});

export function formatarDataHora(iso: string) {
  return dataHora.format(new Date(iso));
}

export function nomeDaManifestacao(protocolo: string | null) {
  return protocolo ?? "Manifestação anônima";
}
