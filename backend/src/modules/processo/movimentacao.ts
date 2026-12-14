import { ApplicationError } from '../../common/errors/application-error.js';
import type {
  Evento,
  Processo,
  Situacao,
} from '../../generated/prisma/client.js';
import type { MovimentarProcesso } from './repositories/processo.repository.js';

const transicoes: Record<Situacao, readonly Situacao[]> = {
  RECEBIDO: ['EM_TRIAGEM'],
  EM_TRIAGEM: ['EM_ANALISE', 'AGUARDANDO_COMPLEMENTO'],
  EM_ANALISE: ['AGUARDANDO_COMPLEMENTO', 'EM_REVISAO'],
  AGUARDANDO_COMPLEMENTO: ['EM_ANALISE'],
  EM_REVISAO: ['EM_ANALISE', 'ENCERRADO'],
  ENCERRADO: ['EM_ANALISE'],
};

export function proximaMovimentacao(
  atual: Processo,
  dados: MovimentarProcesso,
) {
  if (atual.revisao !== dados.revisaoEsperada)
    throw new ApplicationError(409, 'Revisão desatualizada.');
  if (dados.evento === 'TRANSFERENCIA') {
    const setor = dados.setorNovo.trim();
    if (
      !setor ||
      setor === atual.setorAtual ||
      atual.situacao === 'ENCERRADO'
    ) {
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
  if (!transicoes[atual.situacao].includes(situacao)) {
    throw new ApplicationError(422, 'Transição de situação inválida.');
  }
  const reabrindo = atual.situacao === 'ENCERRADO';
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
    encerradoEm: situacao === 'ENCERRADO' ? new Date() : null,
  };
}
