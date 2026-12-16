// Testes de QA (ver docs/qa.md).
import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ProcessoRepository } from '../processo/repositories/processo.repository.js';
import { ItemService } from './item.service.js';

describe('ItemService (QA)', () => {
  it('QA A-1: edição que falha ao reabrir não altera o texto', async () => {
    const conteudo = {
      processoId: 'p',
      textoResposta: 'aprovado',
      versao: 1,
      processo: {
        situacao: 'RESPONDIDO',
        servicoCategoria: { categoriaCodigo: 'MANIFESTACOES' },
        versoesResposta: [{ decisao: 'APROVADA' }],
      },
    };
    const prisma = {
      conteudoProcesso: {
        findUnique: async () => structuredClone(conteudo),
        updateMany: async ({ data }: { data: { textoResposta: string } }) => {
          conteudo.textoResposta = data.textoResposta;
          return { count: 1 };
        },
      },
    };
    const processos = {
      buscar: async () => {
        throw new Error('banco');
      },
    };
    const itens = new ItemService(
      prisma as unknown as PrismaService,
      processos as unknown as ProcessoRepository,
    );
    await expect(itens.salvarTexto('p', 1, 'novo', 'srv')).rejects.toThrow();
    expect(conteudo.textoResposta).toBe('aprovado');
  });
});
