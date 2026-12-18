import { PreVereditoService } from './pre-veredito.service.js';
import type { ItemRepository } from './repositories/item.repository.js';
import type { RagService } from '../rag/rag.service.js';
import type { IaService } from '../ia/ia.service.js';
import type { PreVeredito } from './dto/dicionario.js';

const item = {
  denuncia: false,
  solicitacao: true,
  servicoCodigo: 'SES01',
  rotulo: 'Medicamento de alto custo',
  detalhe: 'Exemplol',
  indicacao: 'Inicial',
};

function montar(opcoes: { ia?: boolean; denuncia?: boolean } = {}) {
  const gravados: { pre: PreVeredito; falha: boolean }[] = [];
  const repo = {
    dadosPreVeredito: vi.fn(async () => ({
      ...item,
      denuncia: !!opcoes.denuncia,
    })),
    documentosDoAcervo: vi.fn(async () => [
      { id: 'd1', tags: ['estadual'], autor: null },
    ]),
    gravarPreVeredito: vi.fn(async (_id, pre: PreVeredito, falha: boolean) => {
      gravados.push({ pre, falha });
    }),
  } as unknown as ItemRepository;
  const rag = {
    buscar: vi.fn(async () => ({
      trechos: [{ documentoId: 'd1', titulo: 'Protocolo', texto: 'Texto' }],
    })),
  };
  const ia = {
    disponivel: !!opcoes.ia,
    preVeredito: vi.fn(async (_dados: object) => ({
      viavel: true,
      analise: 'Conforme o protocolo estadual.',
      conflito: false,
    })),
  };
  const servico = new PreVereditoService(
    repo,
    rag as unknown as RagService,
    ia as unknown as IaService,
  );
  return { servico, gravados, rag, ia };
}

describe('PreVereditoService', () => {
  it('sem IA: motor local conclui com a fonte estadual', async () => {
    const { servico, gravados, ia } = montar();
    await servico.gerar('id');
    expect(ia.preVeredito).not.toHaveBeenCalled();
    expect(gravados[0]).toMatchObject({
      falha: false,
      pre: {
        sugestao: 'VIAVEL',
        origem: 'LOCAL',
        informacoes_incompletas: false,
      },
    });
  });

  it('com IA: usa a sugestão e nunca envia relato, nome ou telefone', async () => {
    const { servico, gravados, ia } = montar({ ia: true });
    await servico.gerar('id');
    expect(gravados[0]?.pre).toMatchObject({
      sugestao: 'VIAVEL',
      origem: 'OPENAI',
    });
    const enviado = JSON.stringify(ia.preVeredito.mock.calls[0]);
    expect(
      Object.keys(ia.preVeredito.mock.calls[0]![0] as object).sort(),
    ).toEqual(['cenario', 'detalhe', 'indicacao', 'trechos']);
    expect(enviado).not.toMatch(/relato|nome|telefone/i);
  });

  it('falha da IA: veredito em branco, motivo e e nova tentativa', async () => {
    const { servico, gravados, ia } = montar({ ia: true });
    ia.preVeredito.mockResolvedValue(null as never);
    await servico.gerar('id');
    expect(gravados[0]).toMatchObject({
      falha: true,
      pre: {
        sugestao: null,
        motivos_incompletos: ['e'],
        informacoes_incompletas: true,
      },
    });
  });

  it('falha da busca no acervo: motivo e', async () => {
    const { servico, gravados, rag } = montar();
    rag.buscar.mockRejectedValue(new Error('x'));
    await servico.gerar('id');
    expect(gravados[0]).toMatchObject({ falha: true, pre: { sugestao: null } });
  });

  it('denúncia: nem busca nem IA, mesmo com a IA ligada', async () => {
    const { servico, gravados, rag, ia } = montar({ ia: true, denuncia: true });
    await servico.gerar('id');
    expect(rag.buscar).not.toHaveBeenCalled();
    expect(ia.preVeredito).not.toHaveBeenCalled();
    expect(gravados[0]?.pre).toMatchObject({
      sugestao: 'NAO_VIAVEL',
      motivos_incompletos: ['f'],
      origem: 'LOCAL',
    });
  });
});
