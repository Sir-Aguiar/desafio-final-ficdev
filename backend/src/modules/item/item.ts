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
] as const;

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
  tipo: string;
  municipio: string;
  medicamento?: string;
  descricao: string;
}) {
  return [
    'Triagem de viabilidade de medicamento de alto custo (SES01)',
    `Tipo: ${dados.tipo}\nMunicípio: ${dados.municipio}\nMedicamento: ${dados.medicamento ?? 'não informado'}\nMotivo: ${dados.descricao}`,
    'Isto não é o pedido formal e não garante atendimento.',
  ].join('\n\n');
}
