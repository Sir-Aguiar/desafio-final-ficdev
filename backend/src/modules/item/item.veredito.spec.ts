import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ProcessoRepository } from '../processo/repositories/processo.repository.js';
import { ItemService, type Decisao } from './item.service.js';

function montar(categoriaCodigo: string) {
  const updateMany = vi.fn(async () => ({ count: 1 }));
  const registro = {
    processoId: 'p',
    textoResposta: '',
    processo: {
      situacao: 'RECEBIDO',
      versoesResposta: [],
      servicoCategoria: { categoriaCodigo, servico: { codigo: 'SES04' } },
    },
  };
  const servico = new ItemService(
    {
      conteudoProcesso: { findUnique: async () => registro, updateMany },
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
    { veredito: 'NAO_VIAVEL' },
  ])('recusa %j sem gravar', async (dados) => {
    const { decidir, updateMany } = montar('SOLICITACOES');
    await expect(decidir(dados)).rejects.toMatchObject({ status: 422 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('recusa veredito em manifestação', async () => {
    const { decidir, updateMany } = montar('MANIFESTACOES');
    await expect(decidir({ veredito: 'VIAVEL' })).rejects.toMatchObject({
      status: 422,
    });
    expect(updateMany).not.toHaveBeenCalled();
  });
});
