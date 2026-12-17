import { ApplicationError } from '../../common/errors/application-error.js';
import type {
  Evento,
  Processo,
  Situacao,
} from '../../generated/prisma/client.js';
import type { MovimentarProcesso } from './repositories/processo.repository.js';

const transicoes: Record<Situacao, readonly Situacao[]> = {
  RECEBIDO: ['EM_TRIAGEM', 'ERRO_PROCESSAMENTO'],
  EM_TRIAGEM: ['EM_ANALISE', 'AGUARDANDO_COMPLEMENTO', 'ERRO_PROCESSAMENTO'],
  EM_ANALISE: ['AGUARDANDO_COMPLEMENTO', 'EM_REVISAO', 'ERRO_PROCESSAMENTO'],
  AGUARDANDO_COMPLEMENTO: ['EM_ANALISE'],
  ERRO_PROCESSAMENTO: ['RECEBIDO', 'EM_TRIAGEM', 'EM_ANALISE'],
  EM_REVISAO: ['APROVADO', 'EM_CORRECAO', 'ENCERRADO'],
  EM_CORRECAO: ['EM_ANALISE'],
  APROVADO: ['RESPONDIDO', 'EM_ANALISE'],
  RESPONDIDO: ['EM_ANALISE'],
  ENCERRADO: ['EM_ANALISE'],
};

const codigosErro = new Set([
  'FALHA_EXTRACAO',
  'LIMITE_TENTATIVAS',
  'DICIONARIO_INVALIDO',
]);

function concluido(situacao: Situacao) {
  return situacao === 'RESPONDIDO' || situacao === 'ENCERRADO';
}

export function proximaMovimentacao(
  atual: Processo,
  dados: MovimentarProcesso,
  agora: Date,
  anteriorAoErro?: Situacao | null,
) {
  if (dados.evento === 'TRANSFERENCIA') {
    const setor = dados.setorNovo.trim();
    if (!setor || setor === atual.setorAtual || concluido(atual.situacao)) {
      throw new ApplicationError(422, 'Transferência de setor inválida.');
    }
    return {
      evento: dados.evento,
      situacao: atual.situacao,
      setor,
      encerradoEm: atual.encerradoEm,
    };
  }

  const situacao = dados.situacaoNova;
  // Uma inconsistência detectada após a decisão também bloqueia a entrega.
  const falhaDicionario =
    situacao === 'ERRO_PROCESSAMENTO' &&
    dados.origem === 'SISTEMA' &&
    dados.motivo === 'DICIONARIO_INVALIDO';
  const revisaoDeAprovada =
    atual.situacao === 'APROVADO' && situacao === 'EM_ANALISE';
  if (
    (!falhaDicionario && !transicoes[atual.situacao].includes(situacao)) ||
    (revisaoDeAprovada &&
      (dados.origem !== 'SERVIDOR' ||
        !dados.responsavelRef ||
        dados.motivo !== 'REVISAO_RESPOSTA'))
  ) {
    throw new ApplicationError(422, 'Transição de situação inválida.');
  }
  if (
    situacao === 'ERRO_PROCESSAMENTO' &&
    (dados.origem !== 'SISTEMA' ||
      !dados.motivo ||
      !codigosErro.has(dados.motivo))
  ) {
    throw new ApplicationError(
      422,
      'Informe um código de erro válido para a movimentação do sistema.',
    );
  }
  if (
    atual.situacao === 'ERRO_PROCESSAMENTO' &&
    (dados.origem !== 'SISTEMA' || situacao !== anteriorAoErro)
  ) {
    throw new ApplicationError(
      422,
      'A retomada pelo sistema deve voltar à situação anterior ao erro.',
    );
  }
  const reabrindo = concluido(atual.situacao) && !falhaDicionario;
  if (
    (situacao === 'ENCERRADO' || reabrindo) &&
    (dados.origem !== 'SERVIDOR' ||
      !dados.responsavelRef ||
      !dados.motivo?.trim())
  ) {
    throw new ApplicationError(
      422,
      'Informe o servidor responsável e o motivo.',
    );
  }
  const evento: Evento = reabrindo ? 'REABERTURA' : 'MUDANCA_SITUACAO';
  return {
    evento,
    situacao,
    setor: atual.setorAtual,
    encerradoEm: concluido(situacao) ? agora : null,
  };
}
