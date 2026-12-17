import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ProcessoRepository } from '../processo/repositories/processo.repository.js';
import type { Decisao } from './item.types.js';
import { PrismaItemRepository } from './repositories/prisma-item.repository.js';

function montar(categoriaCodigo: string) {
  const updateMany = vi.fn(async () => ({ count: 1 }));
  const registro = {
    processoId: 'p',
    versao: 1,
    resultadoTriagem: null,
    textoResposta: '',
    processo: {
      situacao: 'RECEBIDO',
      versoesResposta: [],
      servicoCategoria: { categoriaCodigo, servico: { codigo: 'SES04' } },
    },
  };
  const tx = {
    $queryRaw: vi.fn(async () => []),
    conteudoProcesso: { findUnique: async () => registro, updateMany },
  };
  const servico = new PrismaItemRepository(
    {
      $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
    } as unknown as PrismaService,
    {} as ProcessoRepository,
  );
  const decidir = (dados: Partial<Decisao>) =>
    servico.decidir(
      'p',
      { versao: 1, texto: 'resposta', decisao: 'APROVADA', ...dados },
      's',
    );
  return { decidir, updateMany };
}

describe('veredito da solicitação', () => {
  it.each<Partial<Decisao>>([
    {},
    { decisao: 'REPROVADA', justificativa: 'x' },
    { resultadoTriagem: 'NAO_VIAVEL' },
  ])('recusa %j sem gravar', async (dados) => {
    const { decidir, updateMany } = montar('SOLICITACOES');
    await expect(decidir(dados)).rejects.toMatchObject({ status: 422 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('recusa veredito em manifestação', async () => {
    const { decidir, updateMany } = montar('MANIFESTACOES');
    await expect(decidir({ resultadoTriagem: 'VIAVEL' })).rejects.toMatchObject(
      {
        status: 422,
      },
    );
    expect(updateMany).not.toHaveBeenCalled();
  });
});
