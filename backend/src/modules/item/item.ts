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

export function montarMinuta(dados: {
  tipo: string;
  municipio: string;
  descricao: string;
  documentos: readonly { nome: string; obrigatorio: boolean }[];
}) {
  const documentos = dados.documentos.length
    ? dados.documentos
        .map((d) => `- ${d.nome}${d.obrigatorio ? '' : ' (opcional)'}`)
        .join('\n')
    : '- Nenhum documento cadastrado no catálogo.';
  return [
    'Minuta de solicitação de medicamento de alto custo (SES01)',
    `Tipo: ${dados.tipo}\nMunicípio: ${dados.municipio}\nDescrição: ${dados.descricao}`,
    `Documentos a apresentar:\n${documentos}`,
    'Os documentos não foram conferidos.',
  ].join('\n\n');
}
