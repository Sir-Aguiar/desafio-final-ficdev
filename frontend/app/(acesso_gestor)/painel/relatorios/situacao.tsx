"use client";

import Chip from "@mui/material/Chip";
import type { SituacaoRelatorio, TipoDecisao } from "./acesso";

export const rotulosDaSituacao: Record<SituacaoRelatorio, string> = {
  AGUARDANDO_REVISAO: "Aguardando revisão",
  EM_CORRECAO: "Em correção",
  APROVADO: "Aprovado",
  REPROVADO: "Reprovado",
};

const coresDaSituacao = {
  AGUARDANDO_REVISAO: "warning",
  EM_CORRECAO: "info",
  APROVADO: "success",
  REPROVADO: "error",
} as const satisfies Record<SituacaoRelatorio, string>;

export const rotulosDaDecisao: Record<TipoDecisao, string> = {
  APROVADO: "Aprovou",
  CORRECAO: "Solicitou correção",
  REPROVADO: "Reprovou",
};

export function ChipSituacao({ situacao }: { situacao: SituacaoRelatorio }) {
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

export function formatarData(data: string) {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

export function formatarPeriodo(periodo: { inicio: string; fim: string }) {
  return `${formatarData(periodo.inicio)} a ${formatarData(periodo.fim)}`;
}
