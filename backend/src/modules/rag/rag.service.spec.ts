import type { EnvService } from '../../config/env.service.js';
import type { AuditoriaService } from '../auditoria/auditoria.service.js';
import type { EmbeddingService } from '../../infra/openai/embedding.service.js';
import type { BuscarTrechosDto } from './dto/buscar-trechos.dto.js';
import { RagService } from './rag.service.js';
import type { TrechoRepository } from './repositories/trecho.repository.js';

function pedido(limite = 4): BuscarTrechosDto {
  return {
    pergunta: 'Quais documentos preciso?',
    servicoCodigo: 'SES04',
    limite,
  } as BuscarTrechosDto;
}

function montar() {
  const trechos = {
    servicoAtivoPorCodigo: vi.fn(),
    buscar: vi.fn(),
  };
  const embeddings = { vetorizar: vi.fn() };
  const env = { get: vi.fn().mockReturnValue(0.6) };
  const auditoria = { receber: vi.fn().mockResolvedValue({}) };
  const service = new RagService(
    trechos as unknown as TrechoRepository,
    embeddings as unknown as EmbeddingService,
    env as unknown as EnvService,
    auditoria as unknown as AuditoriaService,
  );
  return { service, trechos, embeddings, env, auditoria };
}

describe('RagService', () => {
  it('responde 404 sem chamar a OpenAI quando o serviço não existe', async () => {
    const { service, trechos, embeddings } = montar();
    trechos.servicoAtivoPorCodigo.mockResolvedValue(null);

    await expect(service.buscar(pedido())).rejects.toMatchObject({
      status: 404,
      message: 'Serviço não encontrado.',
    });
    expect(embeddings.vetorizar).not.toHaveBeenCalled();
    expect(trechos.buscar).not.toHaveBeenCalled();
  });

  it('devolve lista vazia quando nenhum trecho passa do corte', async () => {
    const { service, trechos, embeddings } = montar();
    trechos.servicoAtivoPorCodigo.mockResolvedValue({ id: 'servico-1' });
    embeddings.vetorizar.mockResolvedValue([0.1]);
    trechos.buscar.mockResolvedValue([]);

    await expect(service.buscar(pedido())).resolves.toEqual({ trechos: [] });
  });

  it('repassa o limite e o corte e não expõe o vetor', async () => {
    const { service, trechos, embeddings, env, auditoria } = montar();
    trechos.servicoAtivoPorCodigo.mockResolvedValue({ id: 'servico-1' });
    embeddings.vetorizar.mockResolvedValue([0.2, 0.3]);
    trechos.buscar.mockResolvedValue([
      {
        conteudo: 'Apresente a receita.',
        titulo: 'Nota técnica',
        documentoId: '6f1c2b3a-1111-4222-8333-444455556666',
        nomeArquivo: 'nota.md',
        indice: 0,
        distancia: 0.21,
        origem: { pagina: 2 },
      },
    ]);

    const resposta = await service.buscar(pedido(2));

    expect(env.get).toHaveBeenCalledWith('RAG_DISTANCIA_MAXIMA');
    expect(trechos.buscar).toHaveBeenCalledWith({
      vetor: [0.2, 0.3],
      servicoId: 'servico-1',
      limite: 2,
      distanciaMaxima: 0.6,
    });
    expect(resposta).toEqual({
      trechos: [
        {
          texto: 'Apresente a receita.',
          titulo: 'Nota técnica',
          documentoId: '6f1c2b3a-1111-4222-8333-444455556666',
          nomeArquivo: 'nota.md',
          indice: 0,
          distancia: 0.21,
          origem: { pagina: 2 },
        },
      ],
    });
    expect(JSON.stringify(resposta)).not.toContain('embedding');
    expect(resposta.trechos[0]).not.toHaveProperty('vetor');
    expect(auditoria.receber).toHaveBeenCalledWith(
      expect.objectContaining({
        ferramenta: 'BUSCAR_TRECHOS',
        resultado: 'CONCLUIDA',
        fontes: [
          {
            documentoId: resposta.trechos[0].documentoId,
            versao: expect.stringMatching(/^SHA256_[A-F0-9]{64}$/),
          },
        ],
      }),
    );
    expect(JSON.stringify(auditoria.receber.mock.calls)).not.toContain(
      pedido().pergunta,
    );
  });
  it('audita falha sem persistir o texto do erro ou pergunta', async () => {
    const { service, trechos, auditoria } = montar();
    trechos.servicoAtivoPorCodigo.mockRejectedValue(new Error('dado privado'));
    await expect(service.buscar(pedido())).rejects.toThrow('dado privado');
    expect(auditoria.receber).toHaveBeenCalledWith(
      expect.objectContaining({
        resultado: 'FALHOU',
        codigoErro: 'FALHA_CONSULTA_ACERVO',
        fontes: [],
      }),
    );
    expect(JSON.stringify(auditoria.receber.mock.calls)).not.toContain(
      'dado privado',
    );
  });

  it.each(['Cardiologia', 'Losartana potássica'])(
    'consulta estruturada busca "%s" sem o vocabulário fixo, já mascarada',
    async (detalhe) => {
      const { service, trechos, embeddings } = montar();
      trechos.servicoAtivoPorCodigo.mockResolvedValue({ id: 'servico-1' });
      embeddings.vetorizar.mockResolvedValue([0.1]);
      trechos.buscar.mockResolvedValue([]);
      const dados = {
        pergunta: `Consulta especializada ${detalhe} 65 99999-0000`,
        servicoCodigo: 'SES04',
        limite: 4,
      } as BuscarTrechosDto;

      await service.buscar(dados);
      expect(embeddings.vetorizar).not.toHaveBeenCalled();

      await service.buscar(dados, { estruturado: true });
      const enviada = embeddings.vetorizar.mock.calls[0]?.[0] as string;
      expect(enviada).toContain(detalhe);
      expect(enviada).not.toContain('99999');
    },
  );
});
