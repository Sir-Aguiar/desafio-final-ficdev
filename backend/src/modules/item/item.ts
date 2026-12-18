import type {
  DecisaoResposta,
  Situacao,
} from '../../generated/prisma/client.js';

export type Fluxo = 'solicitacao' | 'manifestacao';

export const tiposDeSolicitacao = ['Inicial', 'Renovação'] as const;
export const tiposDeManifestacao = [
  'Reclamação',
  'Sugestão',
  'Elogio',
  'Solicitação de providências',
  'Denúncia',
] as const;
export const TIPO_DENUNCIA = 'Denúncia';

type DefinicaoDeCenario = {
  codigo: string;
  rotulo: string;
  detalhe: string;
  perguntaDetalhe: string;
  /** Rótulo da resposta de indicação. Ausente: o cenário não pergunta indicação. */
  indicacao?: string;
  /** Pergunta sim/não/não sei. Vazia ou ausente: o `tipo` segue a lista Inicial/Renovação. */
  perguntaIndicacao?: string;
  /** SES04 (Parte 11): exige documento de encaminhamento ANEXADO antes do pré-veredito. */
  exigeEncaminhamento?: true;
  /** Documento de apoio pedido depois dos dados (todo cenário de solicitação). */
  documentoApoio: { rotulo: string; pergunta: string };
};

const FECHO_DOCUMENTO =
  'Se existir, pode ser também uma decisão judicial. Envie a foto ou a imagem do documento e depois responda "enviei". Se não tiver o documento agora, responda "pular" ou "não tenho".';

/** Cenários de solicitação (Parte 3). Reaproveitam a triagem do SES01. */
export const cenarios = {
  medicamento: {
    codigo: 'SES01',
    rotulo: 'Medicamento de alto custo',
    detalhe: 'Medicamento',
    indicacao: 'Tipo',
    perguntaDetalhe:
      'Qual é o nome do medicamento? Se não souber, responda "não sei".',
    perguntaIndicacao: '',
    documentoApoio: {
      rotulo: 'receita, laudo ou LME',
      pergunta: `Você tem a receita, o laudo ou o LME do medicamento? ${FECHO_DOCUMENTO}`,
    },
  },
  consulta: {
    codigo: 'SES04',
    rotulo: 'Consulta especializada',
    detalhe: 'Especialidade',
    perguntaDetalhe: 'Qual especialidade? Se não souber, responda "não sei".',
    exigeEncaminhamento: true,
    documentoApoio: {
      rotulo: 'encaminhamento médico',
      pergunta: `Você tem o documento de encaminhamento médico, de médico generalista ou de outro médico? ${FECHO_DOCUMENTO}`,
    },
  },
  exame: {
    codigo: 'SES05',
    rotulo: 'Exame',
    detalhe: 'Exame',
    indicacao: 'Tem pedido médico',
    perguntaDetalhe: 'Qual exame? Se não souber, responda "não sei".',
    perguntaIndicacao: 'Você tem pedido médico? (sim, não ou não sei)',
    documentoApoio: {
      rotulo: 'pedido médico',
      pergunta: `Você tem o pedido médico do exame? ${FECHO_DOCUMENTO}`,
    },
  },
  tfd: {
    codigo: 'SES06',
    rotulo: 'Tratamento Fora do Domicílio',
    detalhe: 'Tratamento',
    indicacao: 'Tem indicação médica',
    perguntaDetalhe: 'Qual tratamento? Se não souber, responda "não sei".',
    perguntaIndicacao: 'Você tem indicação médica? (sim, não ou não sei)',
    documentoApoio: {
      rotulo: 'indicação médica',
      pergunta: `Você tem a indicação médica do tratamento? ${FECHO_DOCUMENTO}`,
    },
  },
  transplante: {
    codigo: 'SES08',
    rotulo: 'Transplante',
    detalhe: 'Órgão ou tecido',
    indicacao: 'Tem acompanhamento ou indicação médica',
    perguntaDetalhe: 'Qual órgão ou tecido? Se não souber, responda "não sei".',
    perguntaIndicacao:
      'Você já tem acompanhamento ou indicação médica? (sim, não ou não sei)',
    documentoApoio: {
      rotulo: 'indicação médica ou laudo',
      pergunta: `Você tem a indicação médica ou o laudo do transplante? ${FECHO_DOCUMENTO}`,
    },
  },
} as const satisfies Record<string, DefinicaoDeCenario>;

export type Cenario = keyof typeof cenarios;
export const chavesDeCenario = Object.keys(cenarios) as [Cenario, ...Cenario[]];

/** Rótulo da resposta de indicação do cenário (SES04 usa o tipo do pedido). */
export const rotuloDaIndicacao = (cenario: Cenario): string =>
  (cenarios[cenario] as DefinicaoDeCenario).indicacao ?? 'Tipo';

/** Pergunta sim/não/não sei do cenário, ou vazio quando o cenário não a faz. */
export const perguntaDaIndicacao = (cenario: Cenario): string =>
  (cenarios[cenario] as DefinicaoDeCenario).perguntaIndicacao ?? '';

/** Só a SES04 exige o encaminhamento anexado (Parte 11, RF-CR-10 a RF-CR-12). */
export const exigeEncaminhamento = (cenario: Cenario): boolean =>
  !!(cenarios[cenario] as DefinicaoDeCenario).exigeEncaminhamento;

/** Documento de apoio do cenário (rótulo e pergunta do passo `encaminhamento`). */
export const documentoDeApoio = (cenario: Cenario) =>
  (cenarios[cenario] as DefinicaoDeCenario).documentoApoio;

/** Contrato do WF-06: todo cenário leva `indicacao` (a SES04 usa "Tipo", sem pergunta sim/não). */
export const cenariosDoWorkflow = () =>
  Object.fromEntries(
    chavesDeCenario.map((c) => [
      c,
      { ...cenarios[c], indicacao: rotuloDaIndicacao(c) },
    ]),
  );

export const cenarioDoServico = (codigo: string): Cenario | undefined =>
  chavesDeCenario.find((chave) => cenarios[chave].codigo === codigo);

export const vereditos = {
  VIAVEL: 'Viável',
  NAO_VIAVEL: 'Não viável',
} as const;
export type Veredito = keyof typeof vereditos;

export const situacoes = {
  AGUARDANDO: 'Aguardando análise',
  APROVADO: 'Aprovado',
  CORRECAO: 'Correção pedida',
  REPROVADO: 'Reprovado',
} as const;

export type SituacaoDoItem = (typeof situacoes)[keyof typeof situacoes];

/** Traduz o ciclo de `Processo` para as quatro situações exibidas. */
export function situacaoDoItem(
  situacao: Situacao,
  ultimaDecisao: DecisaoResposta | null | undefined,
): SituacaoDoItem {
  if (situacao === 'RESPONDIDO') return situacoes.APROVADO;
  if (situacao === 'EM_CORRECAO') {
    return ultimaDecisao === 'REPROVADA'
      ? situacoes.REPROVADO
      : situacoes.CORRECAO;
  }
  return situacoes.AGUARDANDO;
}

/** Ficha inicial. Sem lista de documentos (P-21) e sem contato (P-27). */
export function montarMinuta(dados: {
  cenario?: Cenario;
  tipo: string;
  municipio: string;
  medicamento?: string;
  descricao: string;
  /** Derivado da existência do anexo, nunca de resposta do cidadão. */
  encaminhamentoAnexado?: boolean;
}) {
  const chave = dados.cenario ?? 'medicamento';
  const cenario = cenarios[chave];
  const encaminhamento = exigeEncaminhamento(chave)
    ? `\nEncaminhamento anexado: ${dados.encaminhamentoAnexado ? 'sim' : 'pendente'}`
    : dados.encaminhamentoAnexado === undefined
      ? ''
      : `\nDocumento de apoio: ${dados.encaminhamentoAnexado ? 'anexado' : 'pendente'}`;
  return [
    `Triagem de viabilidade: ${cenario.rotulo} (${cenario.codigo})`,
    `${rotuloDaIndicacao(chave)}: ${dados.tipo}${encaminhamento}\nMunicípio: ${dados.municipio}\n${cenario.detalhe}: ${dados.medicamento ?? 'não informado'}\nMotivo: ${dados.descricao}`,
    'Isto não é o pedido formal e não garante atendimento.',
  ].join('\n\n');
}
