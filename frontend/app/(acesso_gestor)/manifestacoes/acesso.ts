// Única porta de saída desta rota para a API de manifestações.
//
// Os tipos seguem o modelo `operacao` do backend: uma manifestação é um
// Processo da categoria Manifestações, com movimentações, pendências e versões
// da resposta. Relato, anexos e classificação ainda não têm lugar no modelo e
// estão aqui no formato que a tela precisa.
//
// Enquanto a API não existe, as funções simulam o backend em memória: os dados
// voltam ao estado inicial quando a página é recarregada. As transições seguem
// as mesmas regras do backend.

import type { ComplementacaoForm } from "./schemas/complementacao";
import type { RetomadaForm } from "./schemas/retomada";
import type { TriagemForm } from "./schemas/triagem";

export type Situacao =
  | "RECEBIDO"
  | "EM_TRIAGEM"
  | "EM_ANALISE"
  | "AGUARDANDO_COMPLEMENTO"
  | "ERRO_PROCESSAMENTO"
  | "EM_REVISAO"
  | "EM_CORRECAO"
  | "APROVADO"
  | "RESPONDIDO"
  | "ENCERRADO";

export type Modalidade = "IDENTIFICADA" | "SIGILOSA" | "ANONIMA";

export type Evento = "ABERTURA" | "MUDANCA_SITUACAO" | "TRANSFERENCIA" | "REABERTURA";

export type Origem = "CHATBOT" | "PORTAL" | "SERVIDOR" | "SISTEMA";

export type TipoPendencia =
  | "DOCUMENTO_AUSENTE"
  | "DOCUMENTO_ILEGIVEL"
  | "DOCUMENTO_INVALIDO"
  | "DADO_AUSENTE"
  | "DADO_INCONSISTENTE";

export type DecisaoResposta = "APROVADA" | "REPROVADA" | "CORRECAO_SOLICITADA";

export type TipoManifestacao =
  | "RECLAMACAO"
  | "DENUNCIA"
  | "SUGESTAO"
  | "ELOGIO"
  | "SOLICITACAO";

export type Classificacao = {
  tipo: TipoManifestacao;
  assunto: string;
  setor: string;
};

export type Movimentacao = {
  revisao: number;
  evento: Evento;
  situacaoAnterior: Situacao | null;
  situacaoNova: Situacao;
  setorAnterior: string | null;
  setorNovo: string | null;
  origem: Origem;
  responsavel: string | null;
  motivo: string | null;
  registradaEm: string;
};

export type Pendencia = {
  id: string;
  tipo: TipoPendencia;
  item: string;
  abertaEm: string;
  resolvidaEm: string | null;
};

export type VersaoResposta = {
  numero: number;
  conteudo: string;
  criadaEm: string;
  decisao: DecisaoResposta | null;
  revisor: string | null;
  justificativa: string | null;
  decididaEm: string | null;
  publicadaEm: string | null;
};

export type Anexo = {
  nome: string;
  formato: string;
  tamanhoKb: number;
};

export type Manifestacao = {
  id: string;
  protocolo: string | null;
  servico: { codigo: string; nome: string };
  modalidade: Modalidade;
  situacao: Situacao;
  revisao: number;
  setorAtual: string | null;
  municipioIbge: string | null;
  abertaEm: string;
  encerradaEm: string | null;
  relato: string;
  anexos: Anexo[];
  classificacaoSugerida: Classificacao;
  classificacaoConfirmada: Classificacao | null;
  pendencias: Pendencia[];
  movimentacoes: Movimentacao[];
  respostas: VersaoResposta[];
};

export type ResumoManifestacao = Pick<
  Manifestacao,
  | "id"
  | "protocolo"
  | "modalidade"
  | "situacao"
  | "setorAtual"
  | "municipioIbge"
  | "abertaEm"
> & { tipo: TipoManifestacao; assunto: string };

export type FiltrosManifestacao = {
  busca: string;
  situacao: Situacao | null;
  modalidade: Modalidade | null;
  municipio: string | null;
};

export class FalhaManifestacao extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FalhaManifestacao";
  }
}

export function mensagemDaFalha(error: unknown) {
  if (error instanceof FalhaManifestacao) return error;
  // Falha inesperada: registra a causa no console para diagnóstico.
  console.error(error);
  return new FalhaManifestacao("Não foi possível concluir. Tente de novo.");
}

// ---------- Catálogos ----------

export const setores: Record<string, string> = {
  OUVIDORIA: "Ouvidoria",
  REGULACAO: "Regulação",
  ASSIST_FARMACEUTICA: "Assistência Farmacêutica",
  ATENCAO_ESPECIALIZADA: "Atenção Especializada",
  GESTAO_UNIDADES: "Gestão de Unidades de Saúde",
  VIGILANCIA: "Vigilância em Saúde",
};

export const municipios: Record<string, string> = {
  "5103403": "Cuiabá",
  "5108402": "Várzea Grande",
  "5107602": "Rondonópolis",
  "5107909": "Sinop",
  "5107958": "Tangará da Serra",
};

export const assuntos = [
  "Atendimento em unidade de saúde",
  "Medicamentos",
  "Regulação de consultas e exames",
  "Tratamento Fora do Domicílio",
  "Transplantes",
  "Outros",
] as const;

export const itensDeComplementacao = {
  local_fato: { tipo: "DADO_AUSENTE", rotulo: "Local do fato (unidade de saúde)" },
  data_fato: { tipo: "DADO_AUSENTE", rotulo: "Data do fato" },
  nome_medicamento: { tipo: "DADO_AUSENTE", rotulo: "Nome do medicamento" },
  descricao_fato: {
    tipo: "DADO_INCONSISTENTE",
    rotulo: "Descrição do fato (informações contraditórias)",
  },
  comprovante: {
    tipo: "DOCUMENTO_AUSENTE",
    rotulo: "Documento comprobatório (comprovante, receita ou protocolo)",
  },
} as const satisfies Record<string, { tipo: TipoPendencia; rotulo: string }>;

export type ItemDeComplementacao = keyof typeof itensDeComplementacao;

export function nomeDoSetor(codigo: string | null) {
  if (!codigo) return "Sem setor";
  return setores[codigo] ?? codigo;
}

export function nomeDoMunicipio(ibge: string | null) {
  if (!ibge) return "Não informado";
  return municipios[ibge] ?? ibge;
}

// ---------- Simulação ----------

// Na integração, o servidor vem da sessão autenticada. Nomes fictícios.
const servidorSimulado = "Carla Mendes";

const ouvidoria = { codigo: "SES09", nome: "Ouvidoria do SUS" };

function esperar() {
  return new Promise((resolve) => setTimeout(resolve, 400));
}

function copiar<T>(valor: T): T {
  return structuredClone(valor);
}

let sequencia = 0;
function novoId(prefixo: string) {
  sequencia += 1;
  return `${prefixo}-${Date.now().toString(36)}-${sequencia}`;
}

type Passo = Omit<Movimentacao, "revisao">;

function historico(passos: Passo[]): Movimentacao[] {
  return passos.map((passo, indice) => ({ ...passo, revisao: indice + 1 }));
}

function abertura(em: string, setor: string, origem: Origem = "CHATBOT"): Passo {
  return {
    evento: "ABERTURA",
    situacaoAnterior: null,
    situacaoNova: "RECEBIDO",
    setorAnterior: null,
    setorNovo: setor,
    origem,
    responsavel: null,
    motivo: null,
    registradaEm: em,
  };
}

function mudanca(
  de: Situacao,
  para: Situacao,
  setor: string,
  em: string,
  origem: Origem,
  responsavel: string | null = null,
  motivo: string | null = null,
): Passo {
  return {
    evento: "MUDANCA_SITUACAO",
    situacaoAnterior: de,
    situacaoNova: para,
    setorAnterior: setor,
    setorNovo: setor,
    origem,
    responsavel,
    motivo,
    registradaEm: em,
  };
}

function transferencia(
  situacao: Situacao,
  de: string,
  para: string,
  em: string,
  responsavel: string,
): Passo {
  return {
    evento: "TRANSFERENCIA",
    situacaoAnterior: situacao,
    situacaoNova: situacao,
    setorAnterior: de,
    setorNovo: para,
    origem: "SERVIDOR",
    responsavel,
    motivo: null,
    registradaEm: em,
  };
}

function triada(
  em: string,
  ate: string,
  setor: string,
  responsavel = servidorSimulado,
): Passo[] {
  return [
    abertura(em, "OUVIDORIA"),
    mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", em, "SISTEMA"),
    transferencia("EM_TRIAGEM", "OUVIDORIA", setor, ate, responsavel),
    mudanca("EM_TRIAGEM", "EM_ANALISE", setor, ate, "SERVIDOR", responsavel, "Classificação confirmada."),
  ];
}

function manifestacoesIniciais(): Omit<Manifestacao, "revisao">[] {
  const base = {
    servico: ouvidoria,
    encerradaEm: null,
    anexos: [] as Anexo[],
    classificacaoConfirmada: null as Classificacao | null,
    pendencias: [] as Pendencia[],
    respostas: [] as VersaoResposta[],
  };

  return [
    {
      ...base,
      id: "man-0318",
      protocolo: "OUV-2026-000318",
      modalidade: "SIGILOSA",
      situacao: "EM_TRIAGEM",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5103403",
      abertaEm: "2026-12-12T09:14:00-04:00",
      relato:
        "Relato de cobrança para realizar um exame em unidade conveniada ao SUS. A cobrança teria sido feita na recepção, no dia do exame, com a informação de que sem o pagamento o exame não seria feito.",
      anexos: [{ nome: "comprovante-pagamento.pdf", formato: "PDF", tamanhoKb: 184 }],
      classificacaoSugerida: {
        tipo: "DENUNCIA",
        assunto: "Atendimento em unidade de saúde",
        setor: "GESTAO_UNIDADES",
      },
      movimentacoes: historico([
        abertura("2026-12-12T09:14:00-04:00", "OUVIDORIA"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-12-12T09:15:00-04:00", "SISTEMA"),
      ]),
    },
    {
      ...base,
      id: "man-0321",
      protocolo: "OUV-2026-000321",
      modalidade: "IDENTIFICADA",
      situacao: "EM_TRIAGEM",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5108402",
      abertaEm: "2026-12-13T15:40:00-04:00",
      relato:
        "Aguardo há cinco meses o agendamento de consulta com cardiologista. A unidade de saúde informa que o pedido está na regulação, mas não há previsão de data.",
      classificacaoSugerida: {
        tipo: "RECLAMACAO",
        assunto: "Regulação de consultas e exames",
        setor: "REGULACAO",
      },
      movimentacoes: historico([
        abertura("2026-12-13T15:40:00-04:00", "OUVIDORIA", "PORTAL"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-12-13T15:41:00-04:00", "SISTEMA"),
      ]),
    },
    {
      ...base,
      id: "man-anon-1214",
      protocolo: null,
      modalidade: "ANONIMA",
      situacao: "EM_TRIAGEM",
      setorAtual: "OUVIDORIA",
      municipioIbge: null,
      abertaEm: "2026-12-14T08:02:00-04:00",
      relato:
        "Espera de mais de quatro horas no pronto atendimento, sem informação sobre a ordem de chamada. Havia poucas cadeiras e pessoas aguardando em pé.",
      classificacaoSugerida: {
        tipo: "RECLAMACAO",
        assunto: "Atendimento em unidade de saúde",
        setor: "GESTAO_UNIDADES",
      },
      movimentacoes: historico([
        abertura("2026-12-14T08:02:00-04:00", "OUVIDORIA"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-12-14T08:03:00-04:00", "SISTEMA"),
      ]),
    },
    {
      ...base,
      id: "man-0297",
      protocolo: "OUV-2026-000297",
      modalidade: "IDENTIFICADA",
      situacao: "AGUARDANDO_COMPLEMENTO",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5107602",
      abertaEm: "2026-12-08T10:20:00-04:00",
      relato:
        "O medicamento de uso contínuo que retiro todo mês está em falta na farmácia de alto custo há três semanas.",
      classificacaoSugerida: {
        tipo: "RECLAMACAO",
        assunto: "Medicamentos",
        setor: "ASSIST_FARMACEUTICA",
      },
      pendencias: [
        {
          id: "pen-0297-1",
          tipo: "DADO_AUSENTE",
          item: "nome_medicamento",
          abertaEm: "2026-12-08T14:05:00-04:00",
          resolvidaEm: null,
        },
      ],
      movimentacoes: historico([
        abertura("2026-12-08T10:20:00-04:00", "OUVIDORIA"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-12-08T10:21:00-04:00", "SISTEMA"),
        mudanca(
          "EM_TRIAGEM",
          "AGUARDANDO_COMPLEMENTO",
          "OUVIDORIA",
          "2026-12-08T14:05:00-04:00",
          "SERVIDOR",
          "Rafael Lima",
          "Pedido de complementação: Nome do medicamento.",
        ),
      ]),
    },
    {
      ...base,
      id: "man-0284",
      protocolo: "OUV-2026-000284",
      modalidade: "IDENTIFICADA",
      situacao: "EM_ANALISE",
      setorAtual: "ATENCAO_ESPECIALIZADA",
      municipioIbge: "5107909",
      abertaEm: "2026-12-05T11:00:00-04:00",
      relato:
        "Solicito informação sobre o andamento do pedido de ajuda de custo para tratamento em outro estado, feito há dois meses.",
      classificacaoSugerida: {
        tipo: "SOLICITACAO",
        assunto: "Tratamento Fora do Domicílio",
        setor: "ATENCAO_ESPECIALIZADA",
      },
      classificacaoConfirmada: {
        tipo: "SOLICITACAO",
        assunto: "Tratamento Fora do Domicílio",
        setor: "ATENCAO_ESPECIALIZADA",
      },
      movimentacoes: historico(
        triada("2026-12-05T11:00:00-04:00", "2026-12-05T16:30:00-04:00", "ATENCAO_ESPECIALIZADA"),
      ),
    },
    {
      ...base,
      id: "man-0270",
      protocolo: "OUV-2026-000270",
      modalidade: "SIGILOSA",
      situacao: "EM_REVISAO",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5103403",
      abertaEm: "2026-12-01T09:30:00-04:00",
      relato:
        "Quero registrar um elogio à equipe de enfermagem do hospital regional pelo cuidado durante a internação da minha mãe.",
      classificacaoSugerida: {
        tipo: "ELOGIO",
        assunto: "Atendimento em unidade de saúde",
        setor: "OUVIDORIA",
      },
      classificacaoConfirmada: {
        tipo: "ELOGIO",
        assunto: "Atendimento em unidade de saúde",
        setor: "OUVIDORIA",
      },
      movimentacoes: historico([
        abertura("2026-12-01T09:30:00-04:00", "OUVIDORIA"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-12-01T09:31:00-04:00", "SISTEMA"),
        mudanca("EM_TRIAGEM", "EM_ANALISE", "OUVIDORIA", "2026-12-01T13:00:00-04:00", "SERVIDOR", servidorSimulado, "Classificação confirmada."),
        mudanca("EM_ANALISE", "EM_REVISAO", "OUVIDORIA", "2026-12-02T10:00:00-04:00", "SISTEMA"),
      ]),
      respostas: [
        {
          numero: 1,
          conteudo:
            "Agradecemos o seu elogio. A mensagem foi encaminhada à direção do hospital regional e à equipe de enfermagem citada.",
          criadaEm: "2026-12-02T10:00:00-04:00",
          decisao: null,
          revisor: null,
          justificativa: null,
          decididaEm: null,
          publicadaEm: null,
        },
      ],
    },
    {
      ...base,
      id: "man-0251",
      protocolo: "OUV-2026-000251",
      modalidade: "IDENTIFICADA",
      situacao: "RESPONDIDO",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5107958",
      abertaEm: "2026-11-24T14:10:00-04:00",
      encerradaEm: "2026-11-27T11:00:00-04:00",
      relato:
        "Sugiro que a central de regulação envie mensagem de texto avisando a data da consulta, porque muitas pessoas perdem o agendamento por não receber a ligação.",
      classificacaoSugerida: { tipo: "SUGESTAO", assunto: "Outros", setor: "OUVIDORIA" },
      classificacaoConfirmada: {
        tipo: "SUGESTAO",
        assunto: "Regulação de consultas e exames",
        setor: "REGULACAO",
      },
      movimentacoes: historico([
        ...triada("2026-11-24T14:10:00-04:00", "2026-11-24T17:00:00-04:00", "REGULACAO"),
        mudanca("EM_ANALISE", "EM_REVISAO", "REGULACAO", "2026-11-26T09:00:00-04:00", "SISTEMA"),
        mudanca("EM_REVISAO", "APROVADO", "REGULACAO", "2026-11-27T10:40:00-04:00", "SERVIDOR", servidorSimulado),
        mudanca("APROVADO", "RESPONDIDO", "REGULACAO", "2026-11-27T11:00:00-04:00", "SISTEMA"),
      ]),
      respostas: [
        {
          numero: 1,
          conteudo:
            "Agradecemos a sugestão. Ela foi encaminhada à área de regulação, que avalia formas de aviso ao paciente sobre o agendamento.",
          criadaEm: "2026-11-26T09:00:00-04:00",
          decisao: "APROVADA",
          revisor: servidorSimulado,
          justificativa: null,
          decididaEm: "2026-11-27T10:40:00-04:00",
          publicadaEm: "2026-11-27T11:00:00-04:00",
        },
      ],
    },
    {
      ...base,
      id: "man-0233",
      protocolo: "OUV-2026-000233",
      modalidade: "IDENTIFICADA",
      situacao: "ENCERRADO",
      setorAtual: "OUVIDORIA",
      municipioIbge: "5103403",
      abertaEm: "2026-11-18T08:45:00-04:00",
      encerradaEm: "2026-11-19T15:20:00-04:00",
      relato:
        "O plano de saúde particular negou a cobertura de uma cirurgia indicada pelo médico.",
      classificacaoSugerida: { tipo: "RECLAMACAO", assunto: "Outros", setor: "OUVIDORIA" },
      classificacaoConfirmada: { tipo: "RECLAMACAO", assunto: "Outros", setor: "OUVIDORIA" },
      movimentacoes: historico([
        abertura("2026-11-18T08:45:00-04:00", "OUVIDORIA"),
        mudanca("RECEBIDO", "EM_TRIAGEM", "OUVIDORIA", "2026-11-18T08:46:00-04:00", "SISTEMA"),
        mudanca("EM_TRIAGEM", "EM_ANALISE", "OUVIDORIA", "2026-11-18T11:00:00-04:00", "SERVIDOR", "Rafael Lima", "Classificação confirmada."),
        mudanca("EM_ANALISE", "EM_REVISAO", "OUVIDORIA", "2026-11-19T09:00:00-04:00", "SISTEMA"),
        mudanca(
          "EM_REVISAO",
          "ENCERRADO",
          "OUVIDORIA",
          "2026-11-19T15:20:00-04:00",
          "SERVIDOR",
          servidorSimulado,
          "Fora da competência da SES: planos de saúde particulares são regulados pela ANS. Manifestante orientado a procurar a agência.",
        ),
      ]),
    },
  ];
}

// A revisão de cada manifestação é o número do último passo do histórico.
const manifestacoes: Manifestacao[] = manifestacoesIniciais().map((item) => ({
  ...item,
  revisao: item.movimentacoes.length,
}));

function buscar(id: string) {
  const encontrada = manifestacoes.find((item) => item.id === id);
  if (!encontrada) throw new FalhaManifestacao("Manifestação não encontrada.");
  return encontrada;
}

function conferirRevisao(manifestacao: Manifestacao, revisaoLida: number) {
  if (manifestacao.revisao !== revisaoLida) {
    throw new FalhaManifestacao(
      "Esta manifestação foi alterada por outra pessoa. Recarregue a página para ver a versão atual.",
    );
  }
}

function registrar(manifestacao: Manifestacao, passo: Passo) {
  manifestacao.revisao += 1;
  manifestacao.movimentacoes.push({ ...passo, revisao: manifestacao.revisao });
  manifestacao.situacao = passo.situacaoNova;
  manifestacao.setorAtual = passo.setorNovo;
}

function classificacaoAtual(manifestacao: Manifestacao) {
  return manifestacao.classificacaoConfirmada ?? manifestacao.classificacaoSugerida;
}

// ---------- Operações ----------

export async function listarManifestacoes(
  filtros: FiltrosManifestacao,
): Promise<ResumoManifestacao[]> {
  await esperar();
  const busca = filtros.busca.trim().toUpperCase();
  return manifestacoes
    .filter((item) => !filtros.situacao || item.situacao === filtros.situacao)
    .filter((item) => !filtros.modalidade || item.modalidade === filtros.modalidade)
    .filter((item) => !filtros.municipio || item.municipioIbge === filtros.municipio)
    .filter((item) => !busca || (item.protocolo ?? "").toUpperCase().includes(busca))
    .sort((a, b) => b.abertaEm.localeCompare(a.abertaEm))
    .map((item) => {
      const classificacao = classificacaoAtual(item);
      return {
        id: item.id,
        protocolo: item.protocolo,
        modalidade: item.modalidade,
        situacao: item.situacao,
        setorAtual: item.setorAtual,
        municipioIbge: item.municipioIbge,
        abertaEm: item.abertaEm,
        tipo: classificacao.tipo,
        assunto: classificacao.assunto,
      };
    });
}

export async function obterManifestacao(id: string): Promise<Manifestacao> {
  await esperar();
  return copiar(buscar(id));
}

// Triagem: o servidor confirma ou corrige a classificação sugerida e encaminha.
export async function confirmarTriagem(
  id: string,
  revisaoLida: number,
  dados: TriagemForm,
): Promise<Manifestacao> {
  await esperar();
  const manifestacao = buscar(id);
  conferirRevisao(manifestacao, revisaoLida);
  if (manifestacao.situacao !== "EM_TRIAGEM") {
    throw new FalhaManifestacao("Esta manifestação não está em triagem.");
  }
  const sugerida = manifestacao.classificacaoSugerida;
  const corrigida =
    dados.tipo !== sugerida.tipo ||
    dados.assunto !== sugerida.assunto ||
    dados.setor !== sugerida.setor;
  const justificativa = dados.justificativa.trim();
  if (corrigida && !justificativa) {
    throw new FalhaManifestacao("Explique por que a classificação foi corrigida.");
  }

  const agora = new Date().toISOString();
  const setorAtual = manifestacao.setorAtual ?? "OUVIDORIA";
  if (dados.setor !== setorAtual) {
    registrar(
      manifestacao,
      transferencia("EM_TRIAGEM", setorAtual, dados.setor, agora, servidorSimulado),
    );
  }
  registrar(
    manifestacao,
    mudanca(
      "EM_TRIAGEM",
      "EM_ANALISE",
      dados.setor,
      agora,
      "SERVIDOR",
      servidorSimulado,
      corrigida ? `Classificação corrigida: ${justificativa}` : "Classificação confirmada.",
    ),
  );
  manifestacao.classificacaoConfirmada = {
    tipo: dados.tipo,
    assunto: dados.assunto,
    setor: dados.setor,
  };
  return copiar(manifestacao);
}

export async function pedirComplementacao(
  id: string,
  revisaoLida: number,
  dados: ComplementacaoForm,
): Promise<Manifestacao> {
  await esperar();
  const manifestacao = buscar(id);
  conferirRevisao(manifestacao, revisaoLida);
  if (manifestacao.situacao !== "EM_TRIAGEM" && manifestacao.situacao !== "EM_ANALISE") {
    throw new FalhaManifestacao(
      "Só é possível pedir complementação durante a triagem ou a análise.",
    );
  }
  if (manifestacao.modalidade === "ANONIMA") {
    throw new FalhaManifestacao(
      "Manifestação anônima não tem canal de retorno para pedir complementação.",
    );
  }
  const item = itensDeComplementacao[dados.item];
  const aberta = manifestacao.pendencias.some(
    (pendencia) => pendencia.item === dados.item && !pendencia.resolvidaEm,
  );
  if (aberta) {
    throw new FalhaManifestacao("Já existe um pedido aberto para este item.");
  }

  const agora = new Date().toISOString();
  manifestacao.pendencias.push({
    id: novoId("pen"),
    tipo: item.tipo,
    item: dados.item,
    abertaEm: agora,
    resolvidaEm: null,
  });
  const orientacao = dados.orientacao.trim();
  registrar(
    manifestacao,
    mudanca(
      manifestacao.situacao,
      "AGUARDANDO_COMPLEMENTO",
      manifestacao.setorAtual ?? "OUVIDORIA",
      agora,
      "SERVIDOR",
      servidorSimulado,
      `Pedido de complementação: ${item.rotulo}.${orientacao ? ` ${orientacao}` : ""}`,
    ),
  );
  return copiar(manifestacao);
}

// Retorno ao processamento depois que o manifestante complementa.
export async function retomarAnalise(
  id: string,
  revisaoLida: number,
  dados: RetomadaForm,
): Promise<Manifestacao> {
  await esperar();
  const manifestacao = buscar(id);
  conferirRevisao(manifestacao, revisaoLida);
  if (manifestacao.situacao !== "AGUARDANDO_COMPLEMENTO") {
    throw new FalhaManifestacao("Esta manifestação não aguarda complementação.");
  }
  const resolvidas = Object.entries(dados.resolvidas)
    .filter(([, marcada]) => marcada)
    .map(([pendenciaId]) => pendenciaId);
  if (resolvidas.length === 0) {
    throw new FalhaManifestacao("Marque ao menos uma pendência atendida.");
  }

  const agora = new Date().toISOString();
  for (const pendencia of manifestacao.pendencias) {
    if (resolvidas.includes(pendencia.id) && !pendencia.resolvidaEm) {
      pendencia.resolvidaEm = agora;
    }
  }
  registrar(
    manifestacao,
    mudanca(
      "AGUARDANDO_COMPLEMENTO",
      "EM_ANALISE",
      manifestacao.setorAtual ?? "OUVIDORIA",
      agora,
      "SERVIDOR",
      servidorSimulado,
      "Complementação recebida.",
    ),
  );
  return copiar(manifestacao);
}
