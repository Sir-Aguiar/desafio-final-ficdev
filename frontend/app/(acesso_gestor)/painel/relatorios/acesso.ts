// Única porta de saída desta rota para a API de relatórios gerenciais.
//
// Enquanto a API de revisão e a geração automática não existem, as funções
// abaixo simulam o backend em memória: os dados voltam ao estado inicial quando
// a página é recarregada. As regras de revisão estão aqui para a tela se
// comportar como o backend vai exigir; a regra de verdade fica no backend.

import type { DecisaoForm } from "./schemas/decisao";
import type { GerarForm } from "./schemas/gerar";

export type SituacaoRelatorio =
  | "AGUARDANDO_REVISAO"
  | "EM_CORRECAO"
  | "APROVADO"
  | "REPROVADO";

export type TipoDecisao = "APROVADO" | "CORRECAO" | "REPROVADO";

export type CodigoCategoria = "ORIENTACOES" | "SOLICITACOES" | "MANIFESTACOES";

// Formato do pacote de indicadores da minuta gerencial (docs/indicadores.md, seção 7).
export type Indicador = {
  id: string;
  nome: string;
  tipo: "fluxo" | "estoque";
  valor: number;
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
  filtros: { categoria: CodigoCategoria | null };
  versaoDados: { extraidoEm: string; ultimoEventoEm: string };
  geradoEm: string;
  situacao: SituacaoRelatorio;
  indicadores: Indicador[];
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
  console.error(error);
  return new FalhaRelatorio("Não foi possível concluir. Tente de novo.");
}

// Na integração, o revisor vem da sessão autenticada. Nome fictício.
const revisorSimulado = "Carla Mendes";
const geracaoAutomatica = "Geração automática";

function esperar() {
  return new Promise((resolve) => setTimeout(resolve, 500));
}

// Identificador local da simulação. Na integração, quem gera o ID é o backend.
let sequencia = 0;
function novoId(prefixo: string) {
  sequencia += 1;
  return `${prefixo}-${Date.now().toString(36)}-${sequencia}`;
}

function copiar<T>(valor: T): T {
  return structuredClone(valor);
}

const nomesDasCategorias: Record<CodigoCategoria, string> = {
  ORIENTACOES: "Orientações",
  SOLICITACOES: "Solicitações",
  MANIFESTACOES: "Manifestações",
};

export function nomeDaCategoria(categoria: CodigoCategoria | null) {
  return categoria ? nomesDasCategorias[categoria] : "Todas as categorias";
}

// ---------- Simulação dos indicadores e da minuta ----------

const numero = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });

function dataCurta(data: string) {
  const [ano, mes, dia] = data.split("-");
  return `${dia}/${mes}/${ano}`;
}

function diasNoPeriodo(inicio: string, fim: string) {
  const ms = Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`);
  return Math.max(1, Math.round(ms / 86_400_000) + 1);
}

// Valores fictícios, proporcionais ao tamanho do período, para a demonstração.
function indicadoresSimulados(inicio: string, fim: string): Indicador[] {
  const dias = diasNoPeriodo(inicio, fim);
  const abertos = Math.round(dias * 4.9);
  const concluidos = Math.round(abertos * 0.76);
  const emAberto = Math.max(1, abertos - concluidos + 5);
  const pendencias = Math.max(1, Math.round(emAberto * 0.22));
  const atendimentos = Math.round(dias * 17.1);
  const revisoes = Math.max(1, Math.round(concluidos * 0.86));

  return [
    {
      id: "IND-01",
      nome: "Processos abertos",
      tipo: "fluxo",
      valor: abertos,
      unidade: "processos",
      n: null,
      denominador: "Contagem simples no período",
    },
    {
      id: "IND-02",
      nome: "Processos em aberto",
      tipo: "estoque",
      valor: emAberto,
      unidade: "processos",
      n: null,
      denominador: "Situação na data de extração",
    },
    {
      id: "IND-03",
      nome: "Processos concluídos",
      tipo: "fluxo",
      valor: concluidos,
      unidade: "processos",
      n: null,
      denominador: "Respondidos ou encerrados no período",
    },
    {
      id: "IND-05",
      nome: "Tempo de processamento",
      tipo: "fluxo",
      valor: 52.4,
      unidade: "horas (mediana)",
      n: concluidos,
      denominador: "Processos concluídos no período",
    },
    {
      id: "IND-06",
      nome: "Pendências",
      tipo: "estoque",
      valor: pendencias,
      unidade: "processos",
      n: emAberto,
      denominador: "Processos em aberto",
    },
    {
      id: "IND-07",
      nome: "Taxa de complementação",
      tipo: "fluxo",
      valor: 18.2,
      unidade: "%",
      n: abertos,
      denominador: "Processos abertos no período",
    },
    {
      id: "IND-13",
      nome: "Resolução no atendimento",
      tipo: "fluxo",
      valor: 63.5,
      unidade: "%",
      n: atendimentos,
      denominador: "Atendimentos no período",
    },
    {
      id: "IND-15",
      nome: "Aprovação na primeira revisão",
      tipo: "fluxo",
      valor: 81.3,
      unidade: "%",
      n: revisoes,
      denominador: "Processos com ao menos uma decisão de revisão",
    },
  ];
}

function valorDe(indicadores: Indicador[], id: string) {
  const encontrado = indicadores.find((indicador) => indicador.id === id);
  return encontrado ? numero.format(encontrado.valor) : "—";
}

// Texto montado só com os valores do pacote, como o workflow real deve fazer.
function minutaSimulada(
  inicio: string,
  fim: string,
  categoria: CodigoCategoria | null,
  indicadores: Indicador[],
) {
  const v = (id: string) => valorDe(indicadores, id);
  const recorte = categoria
    ? ` na categoria ${nomesDasCategorias[categoria]}`
    : "";

  return [
    `Entre ${dataCurta(inicio)} e ${dataCurta(fim)}, foram abertos ${v("IND-01")} processos${recorte} e concluídos ${v("IND-03")}. Na data de extração, ${v("IND-02")} processos seguiam em aberto.`,
    `O tempo mediano de processamento dos processos concluídos foi de ${v("IND-05")} horas.`,
    `Havia ${v("IND-06")} processos aguardando complementação de documentos ou dados. A taxa de complementação no período foi de ${v("IND-07")}% dos processos abertos.`,
    `No atendimento, ${v("IND-13")}% das demandas foram resolvidas sem abertura de processo. Na revisão das respostas individuais, ${v("IND-15")}% foram aprovadas na primeira revisão.`,
    "Limitações: os números contam pedidos, não pessoas; uma mesma pessoa pode ter mais de um pedido no período. Este texto descreve os números do período e não atribui causas a eles.",
  ].join("\n\n");
}

function novoRelatorio(
  id: string,
  inicio: string,
  fim: string,
  categoria: CodigoCategoria | null,
  geradoEm: string,
): Relatorio {
  const indicadores = indicadoresSimulados(inicio, fim);
  return {
    id,
    periodo: { inicio, fim },
    filtros: { categoria },
    versaoDados: { extraidoEm: geradoEm, ultimoEventoEm: geradoEm },
    geradoEm,
    situacao: "AGUARDANDO_REVISAO",
    indicadores,
    limitacoes: [
      "Os números contam pedidos, não pessoas: uma mesma pessoa pode ter mais de um pedido no período.",
    ],
    versoes: [
      {
        versao: 1,
        texto: minutaSimulada(inicio, fim, categoria, indicadores),
        criadaEm: geradoEm,
        autor: geracaoAutomatica,
        origem: "GERADA",
      },
    ],
    decisoes: [],
  };
}

function relatoriosIniciais(): Relatorio[] {
  const novembro = novoRelatorio(
    "rel-2026-11",
    "2026-11-01",
    "2026-11-30",
    null,
    "2026-12-01T08:00:00-04:00",
  );

  const semana = novoRelatorio(
    "rel-2026-s49",
    "2026-11-30",
    "2026-12-06",
    "SOLICITACOES",
    "2026-12-07T08:00:00-04:00",
  );
  // Versão com uma afirmação que os números não sustentam, para a revisão pedir correção.
  semana.versoes[0].texto = semana.versoes[0].texto.replace(
    "dos processos abertos.",
    "dos processos abertos, o que mostra piora na qualidade dos pedidos.",
  );
  semana.situacao = "EM_CORRECAO";
  semana.decisoes.push({
    id: "dec-s49-1",
    versao: 1,
    decisao: "CORRECAO",
    revisor: revisorSimulado,
    decididaEm: "2026-12-07T14:20:00-04:00",
    justificativa:
      "O texto afirma piora na qualidade dos pedidos, mas não há comparação com outro período. Descrever só o valor do período.",
  });

  const outubro = novoRelatorio(
    "rel-2026-10",
    "2026-10-01",
    "2026-10-31",
    null,
    "2026-11-03T08:00:00-04:00",
  );
  outubro.versoes.push({
    versao: 2,
    texto: outubro.versoes[0].texto.replace(
      "Havia ",
      "Na data de extração, havia ",
    ),
    criadaEm: "2026-11-03T10:05:00-04:00",
    autor: revisorSimulado,
    origem: "EDITADA",
  });
  outubro.situacao = "APROVADO";
  outubro.decisoes.push({
    id: "dec-10-1",
    versao: 2,
    decisao: "APROVADO",
    revisor: revisorSimulado,
    decididaEm: "2026-11-03T10:12:00-04:00",
    justificativa: null,
  });

  const setembro = novoRelatorio(
    "rel-2026-09",
    "2026-09-01",
    "2026-09-30",
    "MANIFESTACOES",
    "2026-10-02T08:00:00-04:00",
  );
  setembro.situacao = "REPROVADO";
  setembro.decisoes.push({
    id: "dec-09-1",
    versao: 1,
    decisao: "REPROVADO",
    revisor: revisorSimulado,
    decididaEm: "2026-10-02T16:40:00-04:00",
    justificativa:
      "Período gerado com dados de homologação. Gerar de novo após a carga definitiva.",
  });

  return [semana, novembro, outubro, setembro];
}

let relatorios: Relatorio[] = relatoriosIniciais();

function buscar(id: string) {
  const relatorio = relatorios.find((item) => item.id === id);
  if (!relatorio) throw new FalhaRelatorio("Relatório não encontrado.");
  return relatorio;
}

function versaoAtual(relatorio: Relatorio) {
  return relatorio.versoes[relatorio.versoes.length - 1];
}

// ---------- Operações ----------

export async function listarRelatorios(
  situacao: SituacaoRelatorio | null,
): Promise<ResumoRelatorio[]> {
  await esperar();
  return relatorios
    .filter((relatorio) => !situacao || relatorio.situacao === situacao)
    .sort((a, b) => b.geradoEm.localeCompare(a.geradoEm))
    .map((relatorio) => ({
      id: relatorio.id,
      periodo: copiar(relatorio.periodo),
      filtros: copiar(relatorio.filtros),
      geradoEm: relatorio.geradoEm,
      situacao: relatorio.situacao,
      versaoAtual: versaoAtual(relatorio).versao,
    }));
}

export async function obterRelatorio(id: string): Promise<Relatorio> {
  await esperar();
  return copiar(buscar(id));
}

// Pede à geração automática uma minuta nova para o período.
export async function gerarMinuta(dados: GerarForm): Promise<string> {
  await esperar();
  const agora = new Date().toISOString();
  const relatorio = novoRelatorio(
    novoId("rel"),
    dados.inicio,
    dados.fim,
    dados.categoria === "TODAS" ? null : dados.categoria,
    agora,
  );
  relatorios = [relatorio, ...relatorios];
  return relatorio.id;
}

export async function salvarVersao(
  id: string,
  versaoLida: number,
  texto: string,
): Promise<Relatorio> {
  await esperar();
  const relatorio = buscar(id);
  if (relatorio.situacao !== "AGUARDANDO_REVISAO") {
    throw new FalhaRelatorio(
      "Só é possível editar um relatório que aguarda revisão.",
    );
  }
  if (versaoAtual(relatorio).versao !== versaoLida) {
    throw new FalhaRelatorio(
      "Outra pessoa salvou uma versão mais nova. Recarregue a página para ver.",
    );
  }
  relatorio.versoes.push({
    versao: versaoLida + 1,
    texto: texto.trim(),
    criadaEm: new Date().toISOString(),
    autor: revisorSimulado,
    origem: "EDITADA",
  });
  return copiar(relatorio);
}

const situacaoDepoisDe: Record<TipoDecisao, SituacaoRelatorio> = {
  APROVADO: "APROVADO",
  CORRECAO: "EM_CORRECAO",
  REPROVADO: "REPROVADO",
};

export async function decidir(
  id: string,
  versaoLida: number,
  dados: DecisaoForm,
): Promise<Relatorio> {
  await esperar();
  const relatorio = buscar(id);
  if (relatorio.situacao !== "AGUARDANDO_REVISAO") {
    throw new FalhaRelatorio("Este relatório já tem uma decisão registrada.");
  }
  if (versaoAtual(relatorio).versao !== versaoLida) {
    throw new FalhaRelatorio(
      "Há uma versão mais nova da minuta. Recarregue a página e revise de novo.",
    );
  }
  const justificativa = dados.justificativa.trim();
  if (dados.decisao !== "APROVADO" && !justificativa) {
    throw new FalhaRelatorio("Explique o motivo da decisão.");
  }
  relatorio.decisoes.push({
    id: novoId("dec"),
    versao: versaoLida,
    decisao: dados.decisao,
    revisor: revisorSimulado,
    decididaEm: new Date().toISOString(),
    justificativa: justificativa || null,
  });
  relatorio.situacao = situacaoDepoisDe[dados.decisao];
  return copiar(relatorio);
}
