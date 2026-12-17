import type { AuditoriaService } from '../auditoria/auditoria.service.js';
import type { GeracaoService } from '../../infra/openai/geracao.service.js';
import type { RagService } from './rag.service.js';
import { RespostaService } from './resposta.service.js';

const trecho = (titulo: string, conteudo = 'Texto do trecho.') => ({
  conteudo,
  titulo,
  documentoId: '0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  nomeArquivo: 'doc.pdf',
  indice: 0,
  distancia: 0.3,
});

const servicos = [
  { codigo: 'SES01', nome: 'Medicamentos de alto custo', descricao: '...' },
  { codigo: 'SES09', nome: 'Ouvidoria do SUS', descricao: '...' },
];

function montar(
  trechos: ReturnType<typeof trecho>[],
  ...textos: (string | Error)[]
) {
  const recuperar = vi.fn().mockResolvedValue(trechos);
  const servicosAtivos = vi.fn().mockResolvedValue(servicos);
  const gerar = vi.fn();
  for (const texto of textos)
    if (texto instanceof Error) gerar.mockRejectedValueOnce(texto);
    else gerar.mockResolvedValueOnce(texto);
  const receber = vi.fn().mockResolvedValue(undefined);
  const service = new RespostaService(
    { recuperar, servicosAtivos } as unknown as RagService,
    { gerar, modelo: 'gpt-4.1-mini' } as unknown as GeracaoService,
    { receber } as unknown as AuditoriaService,
  );
  return { service, gerar, receber, recuperar };
}

const pergunta = { pergunta: 'Como pedir?', servicoCodigo: 'SES01', limite: 4 };

describe('RespostaService', () => {
  it('redige a resposta e lista cada fonte uma vez', async () => {
    const { service, gerar, receber } = montar(
      [trecho('Lei 8.080'), trecho('Lei 8.080'), trecho('Manual')],
      'Pela Lei nº 8.080/1990, ...',
    );

    const resultado = await service.responder(pergunta);

    expect(resultado.resposta).toBe('Pela Lei nº 8.080/1990, ...');
    expect(resultado.fontes.map((f) => f.titulo)).toEqual([
      'Lei 8.080',
      'Manual',
    ]);
    expect(gerar.mock.calls[0][1]).toContain('Pergunta: Como pedir?');
    expect(receber).toHaveBeenCalledWith(
      expect.objectContaining({
        resultado: 'CONCLUIDA',
        ferramenta: 'RESPONDER_ACERVO',
        modelo: { nome: 'GPT-4.1-MINI', instrucoes: 'RAG_RESPOSTA', versao: 2 },
      }),
    );
    // A auditoria não guarda a pergunta nem a resposta.
    expect(JSON.stringify(receber.mock.calls[0][0])).not.toContain(
      'Como pedir',
    );
  });

  it('sem evidência nos trechos, não responde', async () => {
    const { service } = montar([trecho('Manual')], 'SEM_EVIDENCIA');

    expect(await service.responder(pergunta)).toEqual({
      resposta: null,
      fontes: [],
      servicoCodigo: 'SES01',
      servicoNome: null,
    });
  });

  it('sem trechos, não chama o modelo', async () => {
    const { service, gerar } = montar([], 'não deveria');

    expect((await service.responder(pergunta)).resposta).toBeNull();
    expect(gerar).not.toHaveBeenCalled();
  });

  it('falha do modelo é registrada e repassada', async () => {
    const { service, receber } = montar([trecho('Manual')], new Error('503'));

    await expect(service.responder(pergunta)).rejects.toThrow('503');
    expect(receber).toHaveBeenCalledWith(
      expect.objectContaining({
        resultado: 'FALHOU',
        codigoErro: 'FALHA_CONSULTA_ACERVO',
      }),
    );
  });

  it('sem serviço, o agente classifica e busca no serviço escolhido', async () => {
    const { service, recuperar, receber } = montar(
      [trecho('Lei 8.080')],
      'SES01',
      'A dispensação segue as listas do SUS.',
    );

    const resultado = await service.responder({
      ...pergunta,
      pergunta: 'Qual o horário da farmácia?',
      servicoCodigo: 'OUTROS',
    });

    expect(resultado.servicoCodigo).toBe('SES01');
    expect(resultado.servicoNome).toBe('Medicamentos de alto custo');
    expect(recuperar).toHaveBeenCalledWith(
      expect.objectContaining({ servicoCodigo: 'SES01' }),
    );
    expect(receber).toHaveBeenCalledWith(
      expect.objectContaining({
        etapa: 'CLASSIFICACAO',
        executorTipo: 'AGENTE',
        ferramenta: 'CLASSIFICAR_SERVICO',
        resultado: 'CONCLUIDA',
      }),
    );
  });

  it.each(['OUTROS', 'SES99', 'SES01 ou SES09'])(
    'classificação %j fora do catálogo vira null e não busca',
    async (texto) => {
      const { service, recuperar, receber } = montar([], texto);

      const resultado = await service.responder({
        ...pergunta,
        servicoCodigo: 'OUTROS',
      });

      expect(resultado).toEqual({
        resposta: null,
        fontes: [],
        servicoCodigo: null,
        servicoNome: null,
      });
      expect(recuperar).not.toHaveBeenCalled();
      expect(receber).toHaveBeenCalledWith(
        expect.objectContaining({ resultado: 'ENCAMINHADA' }),
      );
    },
  );
});

describe('RespostaService com contexto', () => {
  it('usa a pergunta anterior para classificar e buscar a continuação', async () => {
    const { service, gerar, recuperar } = montar(
      [trecho('Lei 8.080')],
      'SES01',
      'Em Mato Grosso, ...',
    );

    await service.responder({
      ...pergunta,
      pergunta: 'e aqui em Mato Grosso?',
      servicoCodigo: 'OUTROS',
      contexto: 'Onde consigo remédio caro?',
    });

    expect(gerar.mock.calls[0][1]).toContain('Onde consigo remédio caro?');
    expect(recuperar).toHaveBeenCalledWith(
      expect.objectContaining({
        pergunta: 'Onde consigo remédio caro?\ne aqui em Mato Grosso?',
      }),
    );
    expect(gerar.mock.calls[1][1]).toContain(
      'Pergunta anterior do cidadão (só para contexto): Onde consigo remédio caro?',
    );
    expect(gerar.mock.calls[1][1]).toContain(
      'Pergunta: e aqui em Mato Grosso?',
    );
  });
});

describe('RespostaService: leitura da classificação', () => {
  it.each(['SES01', 'SES01.', '**SES01**', 'Serviço: SES01'])(
    'aceita %j como SES01',
    async (texto) => {
      const { service, recuperar } = montar([], texto);

      await service.responder({ ...pergunta, servicoCodigo: 'OUTROS' });

      expect(recuperar).toHaveBeenCalledWith(
        expect.objectContaining({ servicoCodigo: 'SES01' }),
      );
    },
  );
});
