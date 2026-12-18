// Contrato de leitura do replay (espelha backend/src/modules/trilha/trilha.tipos.ts).
// Só códigos, ids e números: nunca texto do cidadão ou do bot.

export type Canal = "WEB" | "WHATSAPP";
export type EstadoTrilha = "COM_TRILHA" | "SEM_TRILHA" | "SIGILO";
export type Motor = "REGRA" | "LOCAL" | "OPENAI";
export type ResultadoPasso =
  "CONCLUIDA" | "FALHOU" | "NOVA_TENTATIVA" | "ENCAMINHADA" | "BLOQUEADA" | "CONTINGENCIA";

export const FLUXOS = ["DUVIDA", "SOLICITACAO", "MANIFESTACAO", "CONSULTA", "MENU"] as const;
export const DESFECHOS = [
  "REGISTRADO", "CONSULTADO", "ORIENTADO", "CANCELADO", "EXPIRADO", "ABANDONADO", "URGENCIA", "INDISPONIVEL",
] as const;
export type Fluxo = (typeof FLUXOS)[number];
export type Desfecho = (typeof DESFECHOS)[number];

export const MACROETAPAS = [
  "ENTRADA_CONSENTIMENTO", "ROTEAMENTO", "COLETA_DADOS", "CONSULTA_ACERVO",
  "RESPOSTA", "REGISTRO_PROTOCOLO", "REVISAO_HUMANA",
] as const;
export type Macroetapa = (typeof MACROETAPAS)[number];

export const rotuloMacroetapa: Record<Macroetapa, string> = {
  ENTRADA_CONSENTIMENTO: "Entrada e consentimento",
  ROTEAMENTO: "Roteamento",
  COLETA_DADOS: "Coleta de dados",
  CONSULTA_ACERVO: "Consulta ao acervo/ferramentas",
  RESPOSTA: "Resposta",
  REGISTRO_PROTOCOLO: "Registro e protocolo",
  REVISAO_HUMANA: "Revisão humana",
};

export type NoCatalogo = {
  no: string;
  rotulo: string;
  macroetapa: Macroetapa;
  origem: string;
  /** Nó exclusivo de um canal só aparece nele; null vale para os dois. */
  canal: Canal | null;
  nomeN8n: string | null;
  /** Não instrumentado aparece no esqueleto mas nunca acende. */
  instrumentado: boolean;
};
export type Ligacao = { de: string; para: string };
export type Catalogo = { versao: string; nos: NoCatalogo[]; ligacoes: Ligacao[] };

export type PassoSaida = {
  tipo: "PASSO";
  sequencia: number;
  ocorridoEm: string;
  no: string;
  noRemovido: boolean;
  macroetapa: Macroetapa;
  origem: string;
  passoAntes: string | null;
  passoDepois: string | null;
  decisao: string | null;
  ferramenta: string | null;
  motor: Motor;
  resultado: ResultadoPasso;
  duracaoMs: number;
  tentativa: { atual: number; maximo: number } | null;
  codigoErro: string | null;
  fontes: { documentoId: string; titulo: string | null; versao: string }[];
  referencias: { tipo: string; estado: string | null }[];
  versaoFluxo: string;
  tokens: { modelo: string; entrada: number; saida: number; custoUsd: number } | null;
};
export type PassoAusente = { tipo: "NAO_REGISTRADO"; sequencia: number };
export type ItemPasso = PassoSaida | PassoAusente;

export type ResumoMacroetapa = {
  macroetapa: Macroetapa;
  status: "CONCLUIDA" | "COM_FALHA" | "EM_ANDAMENTO" | "NAO_PERCORRIDA";
  passos: number;
  duracaoMs: number;
  falhas: number;
  novasTentativas: number;
};

export type ItemLista =
  | {
      estado: "COM_TRILHA"; atendimentoRef: string; refCurta: string; canal: Canal;
      fluxo: Fluxo | null; desfecho: Desfecho | null; iniciadoEm: string;
      passos: number; falhas: number; protocolo: string | null;
    }
  | {
      estado: "SEM_TRILHA"; atendimentoRef: string; refCurta: string; canal: Canal | null;
      iniciadoEm: string; protocolo: string | null;
    }
  | {
      estado: "SIGILO"; atendimentoRef: string; refCurta: string; canal: Canal | null; iniciadoEm: string;
    };

export type Lista = { itens: ItemLista[]; total: number; page: number; limit: number; totalPages: number };

export type DetalheComTrilha = {
  estado: "COM_TRILHA";
  atendimentoRef: string;
  canal: Canal;
  fluxo: Fluxo | null;
  desfecho: Desfecho | "EM_ANDAMENTO";
  iniciadoEm: string;
  ultimoEm: string;
  versaoFluxo: string;
  protocolo: string | null;
  processoId: string | null;
  passos: ItemPasso[];
  proximo: number | null;
  resumo: {
    macroetapas: ResumoMacroetapa[];
    auditoria: { eventos: number; falhas: number; revisaoHumana: number } | null;
    totais: {
      passos: number; duracaoMs: number; falhas: number; novasTentativas: number;
      tokensEntrada: number; tokensSaida: number; custoUsd: number;
    };
  };
};
export type DetalheSemTrilha = { estado: "SEM_TRILHA" | "SIGILO"; atendimentoRef: string; aviso: string };
export type DetalheResposta = DetalheComTrilha | DetalheSemTrilha;

export type FiltrosLista = {
  inicio: string; fim: string; canal: Canal | ""; fluxo: Fluxo | ""; desfecho: Desfecho | "";
  estado: EstadoTrilha | ""; comFalha: boolean; protocolo: string; page: number;
};

// Mapa acumulado (F-97): rota do backend ainda não existe; formato é suposição.
export type FiltrosMapa = { meses: number; canal: Canal | ""; desfecho: Desfecho | "" };
export type Mapa = {
  atendimentos: number;
  nos: { no: string; passagens: number }[];
  ligacoes: { de: string; para: string; passagens: number }[];
  tokens: number;
  custo: number;
};
