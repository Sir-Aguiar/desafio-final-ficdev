// Única porta de saída desta rota para a API de auditoria.
//
// Cada registro descreve uma operação executada sobre um pedido ou relatório:
// etapa, quem executou, ferramenta, resultado, duração, tentativas, fontes,
// modelo, erro e decisão humana. Não guarda conteúdo de relato, de minuta nem
// dado pessoal.
//
// Enquanto a API não existe, os registros são simulados em memória.

export type Etapa =
  | "RECEPCAO"
  | "EXTRACAO"
  | "CLASSIFICACAO"
  | "CONSULTA_ACERVO"
  | "VERIFICACAO_REGRAS"
  | "GERACAO_MINUTA"
  | "REVISAO_HUMANA"
  | "PUBLICACAO"
  | "CALCULO_INDICADORES";

export type Resultado =
  | "CONCLUIDA"
  | "FALHOU"
  | "NOVA_TENTATIVA"
  | "ENCAMINHADA"
  | "BLOQUEADA";

export type TipoExecutor = "SISTEMA" | "AGENTE" | "SERVIDOR";

export type CodigoErro =
  | "FALHA_EXTRACAO"
  | "LIMITE_TENTATIVAS"
  | "TEMPO_ESGOTADO"
  | "SEM_EVIDENCIA"
  | "PUBLICACAO_SEM_APROVACAO";

export type Referencia = {
  tipo: "MANIFESTACAO" | "SOLICITACAO" | "RELATORIO";
  rotulo: string;
  href: string | null;
};

export type RegistroAuditoria = {
  id: string;
  ocorridoEm: string;
  referencia: Referencia;
  etapa: Etapa;
  executor: { tipo: TipoExecutor; nome: string | null };
  ferramenta: string | null;
  resultado: Resultado;
  duracaoMs: number;
  tentativa: { atual: number; maximo: number } | null;
  fontes: { titulo: string; versao: string }[];
  modelo: { nome: string; instrucoes: string; versao: number } | null;
  codigoErro: CodigoErro | null;
  decisao: { descricao: string; justificativa: string | null } | null;
};

export type FiltrosAuditoria = {
  inicio: string;
  fim: string;
  etapa: Etapa | null;
  resultado: Resultado | null;
  executor: TipoExecutor | null;
  busca: string;
};

export type ResumoAuditoria = {
  total: number;
  falhas: number;
  novasTentativas: number;
  decisoesHumanas: number;
};

export class FalhaAuditoria extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaAuditoria";
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaAuditoria) return error;
  // Falha inesperada: registra a causa no console para diagnóstico.
  console.error(error);
  return new FalhaAuditoria("Não foi possível carregar a auditoria. Tente de novo.");
}

// ---------- Simulação ----------

function esperar() {
  return new Promise((resolve) => setTimeout(resolve, 400));
}

const modelo = "modelo-atendimento";

function manifestacao(id: string, protocolo: string | null): Referencia {
  return {
    tipo: "MANIFESTACAO",
    rotulo: protocolo ?? "Manifestação anônima",
    href: `/manifestacoes/${id}`,
  };
}

function solicitacao(protocolo: string): Referencia {
  return { tipo: "SOLICITACAO", rotulo: protocolo, href: null };
}

function relatorio(id: string, periodo: string): Referencia {
  return {
    tipo: "RELATORIO",
    rotulo: `Relatório de ${periodo}`,
    href: `/painel/relatorios/${id}`,
  };
}

type Parcial = Omit<RegistroAuditoria, "id" | "fontes" | "modelo" | "codigoErro" | "decisao" | "tentativa" | "ferramenta"> &
  Partial<Pick<RegistroAuditoria, "fontes" | "modelo" | "codigoErro" | "decisao" | "tentativa" | "ferramenta">>;

function registros(itens: Parcial[]): RegistroAuditoria[] {
  return itens.map((item, indice) => ({
    id: `aud-${String(indice + 1).padStart(4, "0")}`,
    ferramenta: null,
    tentativa: null,
    fontes: [],
    modelo: null,
    codigoErro: null,
    decisao: null,
    ...item,
  }));
}

const sistema = { tipo: "SISTEMA", nome: null } as const;
const agente = { tipo: "AGENTE", nome: null } as const;
const servidor = (nome: string) => ({ tipo: "SERVIDOR", nome }) as const;

const leiDoUsuario = {
  titulo: "Lei nº 13.460/2017 (direitos do usuário de serviços públicos)",
  versao: "indexada em 10/12/2026",
};

const todos: RegistroAuditoria[] = registros([
  // Manifestação sigilosa: extração falha, tenta de novo e conclui.
  {
    ocorridoEm: "2026-12-12T09:14:05-04:00",
    referencia: manifestacao("man-0318", "OUV-2026-000318"),
    etapa: "RECEPCAO",
    executor: agente,
    ferramenta: "registrar_solicitacao",
    resultado: "CONCLUIDA",
    duracaoMs: 320,
  },
  {
    ocorridoEm: "2026-12-12T09:14:20-04:00",
    referencia: manifestacao("man-0318", "OUV-2026-000318"),
    etapa: "EXTRACAO",
    executor: sistema,
    ferramenta: "extrair_pdf_ocr",
    resultado: "NOVA_TENTATIVA",
    duracaoMs: 30_000,
    tentativa: { atual: 1, maximo: 3 },
    codigoErro: "TEMPO_ESGOTADO",
  },
  {
    ocorridoEm: "2026-12-12T09:14:58-04:00",
    referencia: manifestacao("man-0318", "OUV-2026-000318"),
    etapa: "EXTRACAO",
    executor: sistema,
    ferramenta: "extrair_pdf_ocr",
    resultado: "CONCLUIDA",
    duracaoMs: 8_400,
    tentativa: { atual: 2, maximo: 3 },
  },
  {
    ocorridoEm: "2026-12-12T09:15:02-04:00",
    referencia: manifestacao("man-0318", "OUV-2026-000318"),
    etapa: "CLASSIFICACAO",
    executor: agente,
    ferramenta: "classificar_manifestacao",
    resultado: "CONCLUIDA",
    duracaoMs: 2_150,
    modelo: { nome: modelo, instrucoes: "classificacao-manifestacao", versao: 2 },
  },
  // Manifestação identificada recebida pelo portal.
  {
    ocorridoEm: "2026-12-13T15:40:11-04:00",
    referencia: manifestacao("man-0321", "OUV-2026-000321"),
    etapa: "RECEPCAO",
    executor: sistema,
    ferramenta: "registrar_solicitacao",
    resultado: "CONCLUIDA",
    duracaoMs: 280,
  },
  {
    ocorridoEm: "2026-12-13T15:41:03-04:00",
    referencia: manifestacao("man-0321", "OUV-2026-000321"),
    etapa: "CLASSIFICACAO",
    executor: agente,
    ferramenta: "classificar_manifestacao",
    resultado: "CONCLUIDA",
    duracaoMs: 1_870,
    modelo: { nome: modelo, instrucoes: "classificacao-manifestacao", versao: 2 },
  },
  // Manifestação anônima.
  {
    ocorridoEm: "2026-12-14T08:02:40-04:00",
    referencia: manifestacao("man-anon-1214", null),
    etapa: "RECEPCAO",
    executor: agente,
    ferramenta: "registrar_solicitacao",
    resultado: "CONCLUIDA",
    duracaoMs: 300,
  },
  {
    ocorridoEm: "2026-12-14T08:03:12-04:00",
    referencia: manifestacao("man-anon-1214", null),
    etapa: "CLASSIFICACAO",
    executor: agente,
    ferramenta: "classificar_manifestacao",
    resultado: "CONCLUIDA",
    duracaoMs: 2_040,
    modelo: { nome: modelo, instrucoes: "classificacao-manifestacao", versao: 2 },
  },
  // Decisão humana na triagem: pedido de complementação.
  {
    ocorridoEm: "2026-12-08T14:05:30-04:00",
    referencia: manifestacao("man-0297", "OUV-2026-000297"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Rafael Lima"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: {
      descricao: "Pediu complementação na triagem",
      justificativa: "Falta o nome do medicamento.",
    },
  },
  // Resposta de manifestação: consulta ao acervo e minuta.
  {
    ocorridoEm: "2026-12-02T09:59:10-04:00",
    referencia: manifestacao("man-0270", "OUV-2026-000270"),
    etapa: "CONSULTA_ACERVO",
    executor: agente,
    ferramenta: "buscar_acervo",
    resultado: "CONCLUIDA",
    duracaoMs: 640,
    fontes: [leiDoUsuario],
  },
  {
    ocorridoEm: "2026-12-02T10:00:00-04:00",
    referencia: manifestacao("man-0270", "OUV-2026-000270"),
    etapa: "GERACAO_MINUTA",
    executor: agente,
    ferramenta: "gerar_minuta_individual",
    resultado: "CONCLUIDA",
    duracaoMs: 4_300,
    fontes: [leiDoUsuario],
    modelo: { nome: modelo, instrucoes: "minuta-resposta-ouvidoria", versao: 3 },
  },
  // Resposta aprovada e publicada.
  {
    ocorridoEm: "2026-11-27T10:40:00-04:00",
    referencia: manifestacao("man-0251", "OUV-2026-000251"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Carla Mendes"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: { descricao: "Aprovou a resposta, versão 1", justificativa: null },
  },
  {
    ocorridoEm: "2026-11-27T11:00:00-04:00",
    referencia: manifestacao("man-0251", "OUV-2026-000251"),
    etapa: "PUBLICACAO",
    executor: sistema,
    ferramenta: "publicar_resposta",
    resultado: "CONCLUIDA",
    duracaoMs: 180,
  },
  // Encerramento por servidor.
  {
    ocorridoEm: "2026-11-19T15:20:00-04:00",
    referencia: manifestacao("man-0233", "OUV-2026-000233"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Carla Mendes"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: {
      descricao: "Encerrou a manifestação",
      justificativa: "Fora da competência da SES: planos de saúde particulares são regulados pela ANS.",
    },
  },
  // Solicitação: publicação sem aprovação, bloqueada pela regra.
  {
    ocorridoEm: "2026-12-10T16:22:41-04:00",
    referencia: solicitacao("SOL-2026-001042"),
    etapa: "PUBLICACAO",
    executor: agente,
    ferramenta: "publicar_resposta",
    resultado: "BLOQUEADA",
    duracaoMs: 25,
    codigoErro: "PUBLICACAO_SEM_APROVACAO",
  },
  // Solicitação: áudio que esgotou as tentativas.
  {
    ocorridoEm: "2026-12-09T11:05:10-04:00",
    referencia: solicitacao("SOL-2026-001037"),
    etapa: "EXTRACAO",
    executor: sistema,
    ferramenta: "transcrever_audio",
    resultado: "NOVA_TENTATIVA",
    duracaoMs: 12_000,
    tentativa: { atual: 1, maximo: 3 },
    codigoErro: "FALHA_EXTRACAO",
  },
  {
    ocorridoEm: "2026-12-09T11:06:40-04:00",
    referencia: solicitacao("SOL-2026-001037"),
    etapa: "EXTRACAO",
    executor: sistema,
    ferramenta: "transcrever_audio",
    resultado: "NOVA_TENTATIVA",
    duracaoMs: 11_600,
    tentativa: { atual: 2, maximo: 3 },
    codigoErro: "FALHA_EXTRACAO",
  },
  {
    ocorridoEm: "2026-12-09T11:09:15-04:00",
    referencia: solicitacao("SOL-2026-001037"),
    etapa: "EXTRACAO",
    executor: sistema,
    ferramenta: "transcrever_audio",
    resultado: "FALHOU",
    duracaoMs: 12_300,
    tentativa: { atual: 3, maximo: 3 },
    codigoErro: "LIMITE_TENTATIVAS",
  },
  // Solicitação: acervo sem evidência suficiente, encaminhada a servidor.
  {
    ocorridoEm: "2026-12-06T10:31:00-04:00",
    referencia: solicitacao("SOL-2026-001029"),
    etapa: "CONSULTA_ACERVO",
    executor: agente,
    ferramenta: "buscar_acervo",
    resultado: "ENCAMINHADA",
    duracaoMs: 710,
    codigoErro: "SEM_EVIDENCIA",
  },
  {
    ocorridoEm: "2026-12-06T10:31:05-04:00",
    referencia: solicitacao("SOL-2026-001029"),
    etapa: "VERIFICACAO_REGRAS",
    executor: sistema,
    ferramenta: "verificar_requisitos",
    resultado: "CONCLUIDA",
    duracaoMs: 95,
  },
  // Relatórios gerenciais.
  {
    ocorridoEm: "2026-12-01T07:59:30-04:00",
    referencia: relatorio("rel-2026-11", "01/11 a 30/11/2026"),
    etapa: "CALCULO_INDICADORES",
    executor: sistema,
    ferramenta: "calcular_indicadores",
    resultado: "CONCLUIDA",
    duracaoMs: 1_250,
  },
  {
    ocorridoEm: "2026-12-01T08:00:00-04:00",
    referencia: relatorio("rel-2026-11", "01/11 a 30/11/2026"),
    etapa: "GERACAO_MINUTA",
    executor: agente,
    ferramenta: "gerar_minuta_gerencial",
    resultado: "CONCLUIDA",
    duracaoMs: 5_800,
    modelo: { nome: modelo, instrucoes: "minuta-relatorio-gerencial", versao: 4 },
  },
  {
    ocorridoEm: "2026-12-07T14:20:00-04:00",
    referencia: relatorio("rel-2026-s49", "30/11 a 06/12/2026"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Carla Mendes"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: {
      descricao: "Solicitou correção da minuta, versão 1",
      justificativa:
        "O texto afirma piora na qualidade dos pedidos, mas não há comparação com outro período.",
    },
  },
  {
    ocorridoEm: "2026-11-03T10:12:00-04:00",
    referencia: relatorio("rel-2026-10", "01/10 a 31/10/2026"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Carla Mendes"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: { descricao: "Aprovou a minuta, versão 2", justificativa: null },
  },
  {
    ocorridoEm: "2026-10-02T16:40:00-04:00",
    referencia: relatorio("rel-2026-09", "01/09 a 30/09/2026"),
    etapa: "REVISAO_HUMANA",
    executor: servidor("Carla Mendes"),
    resultado: "CONCLUIDA",
    duracaoMs: 0,
    decisao: {
      descricao: "Reprovou a minuta, versão 1",
      justificativa: "Período gerado com dados de homologação.",
    },
  },
]);

function diaLocal(iso: string) {
  // Data no fuso de Cuiabá, no formato aaaa-mm-dd, para comparar com os filtros.
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Cuiaba" }).format(
    new Date(iso),
  );
}

// ---------- Operações ----------

export async function listarRegistros(
  filtros: FiltrosAuditoria,
): Promise<{ registros: RegistroAuditoria[]; resumo: ResumoAuditoria }> {
  await esperar();
  if (filtros.inicio && filtros.fim && filtros.fim < filtros.inicio) {
    throw new FalhaAuditoria("Informe uma data final igual ou posterior à inicial.");
  }
  const busca = filtros.busca.trim().toUpperCase();
  const encontrados = todos
    .filter((item) => !filtros.inicio || diaLocal(item.ocorridoEm) >= filtros.inicio)
    .filter((item) => !filtros.fim || diaLocal(item.ocorridoEm) <= filtros.fim)
    .filter((item) => !filtros.etapa || item.etapa === filtros.etapa)
    .filter((item) => !filtros.resultado || item.resultado === filtros.resultado)
    .filter((item) => !filtros.executor || item.executor.tipo === filtros.executor)
    .filter((item) => !busca || item.referencia.rotulo.toUpperCase().includes(busca))
    .sort((a, b) => Date.parse(b.ocorridoEm) - Date.parse(a.ocorridoEm));

  return {
    registros: structuredClone(encontrados),
    resumo: {
      total: encontrados.length,
      falhas: encontrados.filter((item) => item.resultado === "FALHOU").length,
      novasTentativas: encontrados.filter((item) => item.resultado === "NOVA_TENTATIVA")
        .length,
      decisoesHumanas: encontrados.filter((item) => item.decisao !== null).length,
    },
  };
}
