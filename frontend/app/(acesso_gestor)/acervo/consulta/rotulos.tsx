"use client";

import Chip from "@mui/material/Chip";
import type { DocumentoListado, OpcaoAcervo } from "./acesso";

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
});

const dia = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "UTC",
});

export function formatarDataHora(valor: string) {
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return dataHora.format(data);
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
  return null;
}

export function formatarTamanho(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.ceil(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

export function formatoDoArquivo(nomeArquivo: string) {
  const extensao = nomeArquivo.split(".").pop();
  if (!extensao || extensao === nomeArquivo) return "Arquivo";
  return extensao.toUpperCase();
}

export function nomeDe(opcoes: OpcaoAcervo[], id: string, ausente: string) {
  return opcoes.find((opcao) => opcao.id === id)?.nome ?? ausente;
}

export function textoDosTrechos(quantidade: number) {
  return quantidade === 1 ? "1 trecho" : `${quantidade} trechos`;
}

export function SeloSituacao({ ativo }: { ativo: boolean }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={ativo ? "success" : "default"}
      label={ativo ? "Ativo" : "Inativo"}
    />
  );
}

export function SeloIndexacao({
  documento,
}: {
  documento: Pick<DocumentoListado, "indexado" | "trechos">;
}) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={documento.indexado ? "default" : "warning"}
      label={
        documento.indexado
          ? `Indexado · ${textoDosTrechos(documento.trechos)}`
          : "Indexação pendente"
      }
    />
  );
}
