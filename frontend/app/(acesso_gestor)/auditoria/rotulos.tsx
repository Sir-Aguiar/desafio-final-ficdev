"use client";

import Chip from "@mui/material/Chip";
import type { CodigoErro, Etapa, Resultado, TipoExecutor } from "./acesso";

export const rotulosDaEtapa: Record<Etapa, string> = {
  RECEPCAO: "Recepção",
  EXTRACAO: "Extração de documentos",
  CLASSIFICACAO: "Classificação",
  CONSULTA_ACERVO: "Consulta ao acervo",
  VERIFICACAO_REGRAS: "Verificação de regras",
  GERACAO_MINUTA: "Geração de minuta",
  REVISAO_HUMANA: "Revisão humana",
  PUBLICACAO: "Publicação da resposta",
  CALCULO_INDICADORES: "Cálculo de indicadores",
};

export const rotulosDoResultado: Record<Resultado, string> = {
  CONCLUIDA: "Concluída",
  FALHOU: "Falhou",
  NOVA_TENTATIVA: "Nova tentativa",
  ENCAMINHADA: "Encaminhada a servidor",
  BLOQUEADA: "Bloqueada por regra",
};

const coresDoResultado = {
  CONCLUIDA: "success",
  FALHOU: "error",
  NOVA_TENTATIVA: "warning",
  ENCAMINHADA: "info",
  BLOQUEADA: "error",
} as const satisfies Record<Resultado, string>;

export const rotulosDoExecutor: Record<TipoExecutor, string> = {
  SISTEMA: "Sistema",
  AGENTE: "Atendimento automático",
  SERVIDOR: "Servidor",
};

export const rotulosDoErro: Record<CodigoErro, string> = {
  FALHA_EXTRACAO: "Falha na extração do conteúdo",
  FALHA_CONSULTA_ACERVO: "Falha ao consultar o acervo ou gerar a resposta",
  FALHA_CLASSIFICACAO: "Falha ao identificar o serviço da pergunta",
  LIMITE_TENTATIVAS: "Limite de tentativas atingido",
  TEMPO_ESGOTADO: "Tempo de execução esgotado",
  SEM_EVIDENCIA: "Acervo sem evidência suficiente para responder",
  PUBLICACAO_SEM_APROVACAO: "Tentativa de publicar resposta sem aprovação",
};

const rotulosDaFerramenta: Record<string, string> = {
  registrar_solicitacao: "Registro do pedido",
  extrair_pdf_ocr: "Leitura de PDF digitalizado (OCR)",
  extrair_pdf_texto: "Leitura de PDF",
  transcrever_audio: "Transcrição de áudio",
  classificar_manifestacao: "Classificação automática",
  buscar_acervo: "Busca no acervo",
  verificar_requisitos: "Conferência de requisitos",
  gerar_minuta_individual: "Geração de minuta de resposta",
  gerar_minuta_gerencial: "Geração de minuta do relatório",
  calcular_indicadores: "Cálculo de indicadores",
  publicar_resposta: "Publicação da resposta",
  buscar_trechos: "Busca de trechos no acervo",
  responder_acervo: "Resposta com base no acervo",
  classificar_servico: "Identificação do serviço pela pergunta",
};

export function nomeDaFerramenta(codigo: string) {
  return rotulosDaFerramenta[codigo.toLowerCase()] ?? codigo;
}

export function ChipResultado({ resultado }: { resultado: Resultado }) {
  return (
    <Chip
      size="small"
      variant="outlined"
      color={coresDoResultado[resultado]}
      label={rotulosDoResultado[resultado]}
    />
  );
}

const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Cuiaba",
});

export function formatarDataHora(iso: string) {
  return dataHora.format(new Date(iso));
}

const segundos = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

export function formatarDuracao(ms: number) {
  if (ms <= 0) return "—";
  if (ms < 1000) return `${ms} ms`;
  return `${segundos.format(ms / 1000)} s`;
}
