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
  },
  consulta: {
    codigo: 'SES04',
    rotulo: 'Consulta especializada',
    detalhe: 'Especialidade',
    indicacao: 'Tem encaminhamento médico',
    perguntaDetalhe: 'Qual especialidade? Se não souber, responda "não sei".',
    perguntaIndicacao: 'Você tem encaminhamento médico? (sim, não ou não sei)',
  },
  exame: {
    codigo: 'SES05',
    rotulo: 'Exame',
    detalhe: 'Exame',
    indicacao: 'Tem pedido médico',
    perguntaDetalhe: 'Qual exame? Se não souber, responda "não sei".',
    perguntaIndicacao: 'Você tem pedido médico? (sim, não ou não sei)',
  },
  tfd: {
    codigo: 'SES06',
    rotulo: 'Tratamento Fora do Domicílio',
    detalhe: 'Tratamento',
    indicacao: 'Tem indicação médica',
    perguntaDetalhe: 'Qual tratamento? Se não souber, responda "não sei".',
    perguntaIndicacao: 'Você tem indicação médica? (sim, não ou não sei)',
  },
  transplante: {
    codigo: 'SES08',
    rotulo: 'Transplante',
    detalhe: 'Órgão ou tecido',
    indicacao: 'Tem acompanhamento ou indicação médica',
    perguntaDetalhe: 'Qual órgão ou tecido? Se não souber, responda "não sei".',
    perguntaIndicacao:
      'Você já tem acompanhamento ou indicação médica? (sim, não ou não sei)',
  },
} as const;

export type Cenario = keyof typeof cenarios;
export const chavesDeCenario = Object.keys(cenarios) as [Cenario, ...Cenario[]];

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
}) {
  const cenario = cenarios[dados.cenario ?? 'medicamento'];
  return [
    `Triagem de viabilidade: ${cenario.rotulo} (${cenario.codigo})`,
    `${cenario.indicacao}: ${dados.tipo}\nMunicípio: ${dados.municipio}\n${cenario.detalhe}: ${dados.medicamento ?? 'não informado'}\nMotivo: ${dados.descricao}`,
    'Isto não é o pedido formal e não garante atendimento.',
  ].join('\n\n');
}
