// Contrato de leitura do replay. Só códigos, ids e números: nunca texto do cidadão ou do bot.

export type Canal = "WEB" | "WHATSAPP";
export type EstadoTrilha = "COM_TRILHA" | "SEM_TRILHA" | "SIGILO";
export type Motor = "REGRA" | "LOCAL" | "OPENAI";
export type ResultadoPasso =
  | "OK" | "FALHA" | "NOVA_TENTATIVA" | "CONTINGENCIA" | "BLOQUEADO"
  | "EXPIRADA" | "ABANDONADA" | "EM_ANDAMENTO";

export const MACROETAPAS = [
  "ENTRADA", "ROTEAMENTO", "COLETA", "CONSULTA", "RESPOSTA", "REGISTRO", "REVISAO",
] as const;
export type Macroetapa = (typeof MACROETAPAS)[number];

export const rotuloMacroetapa: Record<Macroetapa, string> = {
  ENTRADA: "Entrada e consentimento",
  ROTEAMENTO: "Roteamento",
  COLETA: "Coleta de dados",
  CONSULTA: "Consulta ao acervo/ferramentas",
  RESPOSTA: "Resposta",
  REGISTRO: "Registro e protocolo",
  REVISAO: "Revisão humana",
};

export type NoCatalogo = {
  no: string;
  rotulo: string;
  macroetapa: Macroetapa;
  workflow: string;
  /** Nó exclusivo de um canal só aparece nele. */
  canais: Canal[];
};
export type Ligacao = { de: string; para: string };
export type Catalogo = { versao: string; nos: NoCatalogo[]; ligacoes: Ligacao[] };

export type Passo = {
  sequencia: number;
  /** Item "passo não registrado" no lugar de uma lacuna. */
  naoRegistrado: boolean;
  ocorridoEm: string;
  duracaoMs: number | null;
  no: string;
  /** Nó que não existe na versão do catálogo. */
  noRemovido: boolean;
  macroetapa: Macroetapa;
  decisao: string | null;
  ferramenta: string | null;
  motor: Motor;
  resultado: ResultadoPasso;
  tentativa: { atual: number; maximo: number } | null;
  codigoErro: string | null;
  fontes: { titulo: string; versao: string }[];
  modelo: string | null;
  tokensEntrada: number | null;
  tokensSaida: number | null;
  custo: number | null;
};

export type ResumoMacroetapa = {
  macroetapa: Macroetapa;
  status: "CONCLUIDA" | "FALHOU" | "EM_ANDAMENTO" | "NAO_EXECUTADA";
  passos: number;
  tempoMs: number;
  falhas: number;
  novasTentativas: number;
};

export type ItemLista = {
  atendimentoRef: string;
  estado: EstadoTrilha;
  canal: Canal;
  inicio: string;
  /** Ausentes em SIGILO e SEM_TRILHA. */
  fluxo: string | null;
  desfecho: string | null;
  passos: number | null;
  falha: boolean | null;
  protocolo: string | null;
};

export type Detalhe = {
  atendimentoRef: string;
  estado: EstadoTrilha;
  canal: Canal;
  inicio: string;
  fluxo: string | null;
  desfecho: string | null;
  protocolo: { id: string; rotulo: string } | null;
  emAndamento: boolean;
  versaoFluxo: string | null;
  resumo: {
    macroetapas: ResumoMacroetapa[];
    tokens: number;
    custo: number;
  } | null;
  passos: Passo[];
};

export type FiltrosLista = {
  inicio: string;
  fim: string;
  canal: Canal | "";
  resultado: string;
  page: number;
};

export type Lista = { itens: ItemLista[]; totalPages: number };

export type FiltrosMapa = { meses: number; canal: Canal | ""; resultado: string };

export type Mapa = {
  atendimentos: number;
  nos: { no: string; passagens: number }[];
  ligacoes: { de: string; para: string; passagens: number }[];
  tokens: number;
  custo: number;
};

/** Desfechos filtráveis na lista e no mapa. */
export const resultados = [
  { valor: "CONCLUIDO", rotulo: "Concluído" },
  { valor: "ENCAMINHADO", rotulo: "Encaminhado" },
  { valor: "ABANDONADO", rotulo: "Abandonado" },
  { valor: "FALHA", rotulo: "Com falha" },
] as const;
