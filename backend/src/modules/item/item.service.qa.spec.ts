import { PrismaItemRepository } from './repositories/prisma-item.repository.js';
import type { PrismaService } from '../../infra/prisma/prisma.service.js';
import type { ProcessoRepository } from '../processo/repositories/processo.repository.js';
function ambiente(solicitacao = false) {
  const estado = {
    texto: 'original',
    versao: 1,
    movimentos: 0,
    decisoes: 0,
    eventos: 0,
  };
  let falharAuditoria = false;
  const tx = {
    $queryRaw: vi.fn(async () => []),
    conteudoProcesso: {
      findUnique: vi.fn(async () => ({
        processoId: 'p',
        versao: estado.versao,
        textoResposta: estado.texto,
        resultadoTriagem: null,
        processo: {
          protocolo: 'MT-TESTE',
          pendencias: [],
          revisao: 1,
          situacao: 'RECEBIDO',
          servicoCategoria: {
            servico: { codigo: 'SES09' },
            categoriaCodigo: solicitacao ? 'SOLICITACOES' : 'MANIFESTACOES',
          },
          versoesResposta: [],
        },
      })),
      update: vi.fn(async ({ data }) => {
        estado.texto = data.textoResposta;
        estado.versao++;
      }),
    },
    movimentacaoProcesso: {
      create: vi.fn(async () => {
        estado.movimentos++;
      }),
    },
    versaoRespostaProcesso: {
      create: vi.fn(async () => {
        estado.decisoes++;
      }),
    },
    processo: { update: vi.fn(async () => {}) },
    eventoAuditoria: {
      create: vi.fn(async () => {
        if (falharAuditoria) throw new Error('falha de auditoria');
        estado.eventos++;
      }),
    },
  };
  const db = {
    $transaction: async (fn: (client: typeof tx) => Promise<unknown>) => {
      const antes = structuredClone(estado);
      try {
        return await fn(tx);
      } catch (e) {
        Object.assign(estado, antes);
        throw e;
      }
    },
  };
  const repo = new PrismaItemRepository(
    db as unknown as PrismaService,
    {} as ProcessoRepository,
  );
  vi.spyOn(repo, 'detalhar').mockResolvedValue({} as never);
  return {
    repo,
    estado,
    tx,
    falhar: () => {
      falharAuditoria = true;
    },
  };
}
describe('Revisao atomica de itens', () => {
  it('reverte texto, versao e decisao quando auditoria falha', async () => {
    const a = ambiente();
    a.falhar();
    await expect(
      a.repo.decidir(
        'p',
        { versao: 1, texto: 'novo', decisao: 'APROVADA' },
        '60b20609-b984-48dc-87ee-56762fbae81e',
      ),
    ).rejects.toThrow('falha de auditoria');
    expect(a.estado).toEqual({
      texto: 'original',
      versao: 1,
      movimentos: 0,
      decisoes: 0,
      eventos: 0,
    });
  });
  it('grava uma decisao junto da auditoria', async () => {
    const a = ambiente();
    await a.repo.decidir(
      'p',
      { versao: 1, texto: 'novo', decisao: 'APROVADA' },
      '60b20609-b984-48dc-87ee-56762fbae81e',
    );
    expect(a.estado).toMatchObject({
      texto: 'novo',
      versao: 2,
      decisoes: 1,
      eventos: 1,
    });
  });
  it('recusa versao obsoleta antes de gravar', async () => {
    const a = ambiente();
    await expect(
      a.repo.decidir(
        'p',
        { versao: 2, texto: 'novo', decisao: 'APROVADA' },
        'autor',
      ),
    ).rejects.toMatchObject({ status: 409 });
    expect(a.estado.versao).toBe(1);
  });
  it('solicitacao exige resultado de viabilidade', async () => {
    const a = ambiente(true);
    await expect(
      a.repo.decidir(
        'p',
        { versao: 1, texto: 'novo', decisao: 'APROVADA' },
        'autor',
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
  it('nao viavel exige justificativa interna', async () => {
    const a = ambiente(true);
    await expect(
      a.repo.decidir(
        'p',
        {
          versao: 1,
          texto: 'novo',
          decisao: 'APROVADA',
          resultadoTriagem: 'NAO_VIAVEL',
        },
        'autor',
      ),
    ).rejects.toMatchObject({ status: 422 });
  });
});
