export type IconeDeStatus =
  | "caixa"
  | "lupa"
  | "relogio"
  | "pausa"
  | "olho"
  | "lapis"
  | "alerta"
  | "confere"
  | "confere-duplo"
  | "arquivo"
  | "xis";

export type EstiloDeStatus = {
  rotulo: string;
  icone: IconeDeStatus;
  fundo: string;
  texto: string;
};

/** Os 10 estados reais de `Situacao` (backend). Cores com contraste AA (4,5:1). */
export const estadosDeStatus: Record<string, EstiloDeStatus> = {
  RECEBIDO: { rotulo: "Recebida", icone: "caixa", fundo: "#e3f0ff", texto: "#0b3d91" },
  EM_TRIAGEM: { rotulo: "Em triagem", icone: "lupa", fundo: "#dff6fb", texto: "#0b4f5e" },
  EM_ANALISE: { rotulo: "Em análise", icone: "relogio", fundo: "#fff4c2", texto: "#5c4300" },
  AGUARDANDO_COMPLEMENTO: { rotulo: "Aguardando complemento", icone: "pausa", fundo: "#ffe8cc", texto: "#7a3600" },
  EM_REVISAO: { rotulo: "Aguardando revisão", icone: "olho", fundo: "#efe5fb", texto: "#4a1f80" },
  EM_CORRECAO: { rotulo: "Em correção", icone: "lapis", fundo: "#ffd9c2", texto: "#7a2e00" },
  ERRO_PROCESSAMENTO: { rotulo: "Erro de processamento", icone: "alerta", fundo: "#fde0e0", texto: "#8a1010" },
  APROVADO: { rotulo: "Aprovada", icone: "confere", fundo: "#def5e0", texto: "#1b5e20" },
  RESPONDIDO: { rotulo: "Respondida", icone: "confere-duplo", fundo: "#1b5e20", texto: "#ffffff" },
  ENCERRADO: { rotulo: "Encerrada", icone: "arquivo", fundo: "#e8e8e8", texto: "#3d3d3d" },
};

const reprovada: EstiloDeStatus = {
  rotulo: "Reprovada",
  icone: "xis",
  fundo: "#fde0e0",
  texto: "#8a1010",
};

const desconhecido: EstiloDeStatus = {
  rotulo: "Situação desconhecida",
  icone: "alerta",
  fundo: "#e8e8e8",
  texto: "#3d3d3d",
};

export const triagemDeStatus: Record<"VIAVEL" | "NAO_VIAVEL", EstiloDeStatus> = {
  VIAVEL: { rotulo: "Viável", icone: "confere", fundo: "#def5e0", texto: "#1b5e20" },
  NAO_VIAVEL: { rotulo: "Não viável", icone: "xis", fundo: "#fde0e0", texto: "#8a1010" },
};

/**
 * Estilo do selo principal. `situacaoResumida` é o texto reduzido do backend;
 * "Reprovado" (decisão REPROVADA em correção) vira "Reprovada" em vermelho.
 */
export function estiloDoEstado(
  estado: string | undefined,
  situacaoResumida?: string,
): EstiloDeStatus {
  if (estado === "EM_CORRECAO" && situacaoResumida === "Reprovado") return reprovada;
  return (estado && estadosDeStatus[estado]) || desconhecido;
}

function luminancia(hex: string): number {
  const canais = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * canais[0] + 0.7152 * canais[1] + 0.0722 * canais[2];
}

export function contraste(a: string, b: string): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (claro + 0.05) / (escuro + 0.05);
}

export { reprovada as estiloReprovada };

/** Rótulos para legenda e filtro: 10 estados mais "Reprovada". */
export const rotulosDeFiltro: string[] = [
  ...Object.values(estadosDeStatus).map((e) => e.rotulo),
  reprovada.rotulo,
];

export const estiloIncompleto: EstiloDeStatus = {
  rotulo: "Pré-veredito incompleto",
  icone: "alerta",
  fundo: "#e8e8e8",
  texto: "#3d3d3d",
};
