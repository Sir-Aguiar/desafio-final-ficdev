import { ArquivoService } from '../../infra/arquivos/arquivo.service.js';
import { FilaService } from '../../infra/fila/fila.service.js';
import { FILA_INGESTAO } from '../../infra/fila/filas.js';
import { CatalogoRepository } from '../catalogo/repositories/catalogo.repository.js';
import { DocumentoService, type ArquivoRecebido } from './documento.service.js';
import { DocumentoRepository } from './repositories/documento.repository.js';

const servicoId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const gestorId = '3f2b8c1a-5d4e-4f6a-9b7c-2e1d0a9f8b7c';
const jobId = '11111111-1111-4111-8111-111111111111';

const jobNovo = {
  job: {
    id: jobId,
    documentoId: servicoId,
    versao: 1,
    situacao: 'ENFILEIRADO' as const,
  },
  novo: true,
};

const dados = {
  titulo: 'Manual',
  tipo: 'MANUAL' as const,
  servico: servicoId,
  modelo: 'text-embedding-3-small' as const,
  descricao: undefined,
  autor: undefined,
  inicioVigencia: undefined,
  fimVigencia: undefined,
  tags: [],
};

function arquivo(nome = 'manual.pdf', conteudo = 'conteudo'): ArquivoRecebido {
  const buffer = Buffer.from(conteudo);
  return {
    buffer,
    originalname: nome,
    mimetype: 'application/pdf',
    size: buffer.length,
  };
}

describe('DocumentoService', () => {
  it('recusa cadastro sem arquivo', async () => {
    const gravar = vi.fn();
    const service = serviceDe({ gravar });

    await expect(service.criar(dados, gestorId)).rejects.toMatchObject({
      status: 400,
      message: 'Escolha um arquivo.',
    });
    expect(gravar).not.toHaveBeenCalled();
  });

  it('recusa extensão fora do acervo', async () => {
    const gravar = vi.fn();
    const service = serviceDe({ gravar });

    await expect(
      service.criar(dados, gestorId, arquivo('virus.exe')),
    ).rejects.toMatchObject({
      status: 400,
      message: 'Escolha um PDF, DOCX, CSV, XLSX, TXT ou Markdown.',
    });
    expect(gravar).not.toHaveBeenCalled();
  });

  it('aceita documento do Word', async () => {
    const gravar = vi
      .fn()
      .mockResolvedValue({ chave: 'chave.docx', tamanho: 8 });
    const criar = vi.fn().mockResolvedValue({
      id: servicoId,
      chaveArquivo: 'chave.docx',
      nomeArquivo: 'orientacao.docx',
      titulo: 'Manual',
      tipo: 'MANUAL',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
    });
    const service = serviceDe(
      { gravar },
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      { criar },
    );

    await expect(
      service.criar(dados, gestorId, arquivo('orientacao.docx')),
    ).resolves.toMatchObject({ chaveArquivo: 'chave.docx' });
    expect(gravar).toHaveBeenCalledWith(expect.any(Buffer), 'orientacao.docx');
  });

  it('não grava arquivo quando o serviço não existe', async () => {
    const gravar = vi.fn();
    const service = serviceDe(
      { gravar },
      { buscar: vi.fn().mockResolvedValue(null) },
    );

    await expect(service.criar(dados, gestorId, arquivo())).rejects.toMatchObject({
      status: 404,
      message: 'Serviço não encontrado.',
    });
    expect(gravar).not.toHaveBeenCalled();
  });

  it('apaga o arquivo quando a persistência falha', async () => {
    const gravar = vi
      .fn()
      .mockResolvedValue({ chave: 'chave.pdf', tamanho: 8 });
    const remover = vi.fn().mockResolvedValue(undefined);
    const criar = vi.fn().mockRejectedValue(new Error('falha'));
    const service = serviceDe(
      { gravar, remover },
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      { criar },
    );

    await expect(service.criar(dados, gestorId, arquivo())).rejects.toMatchObject({
      status: 500,
      message: 'Falha de persistência.',
    });
    expect(remover).toHaveBeenCalledWith('chave.pdf');
  });

  it('grava metadados com a chave devolvida pelo armazenamento', async () => {
    const gravadoEm = new Date('2026-12-10T00:00:00.000Z');
    const documento = {
      id: servicoId,
      titulo: 'Manual',
      tipo: 'MANUAL',
      servicoId,
      descricao: null,
      autor: null,
      inicioVigencia: gravadoEm,
      fimVigencia: null,
      tags: ['saude'],
      modeloEmbedding: 'text-embedding-3-small',
      chaveArquivo: 'chave.pdf',
      nomeArquivo: 'manual.pdf',
    };
    const gravar = vi
      .fn()
      .mockResolvedValue({ chave: 'chave.pdf', tamanho: 8 });
    const criar = vi.fn().mockResolvedValue(documento);
    const publish = vi.fn().mockResolvedValue('1-0');
    const service = serviceDe(
      { gravar },
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      { criar },
      { publish },
    );

    await expect(service.criar(dados, gestorId, arquivo())).resolves.toEqual(documento);
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({
        servicoId,
        cadastradoPorId: gestorId,
        modeloEmbedding: 'text-embedding-3-small',
        chaveArquivo: 'chave.pdf',
        nomeArquivo: 'manual.pdf',
        tamanhoBytes: 8,
      }),
    );
    expect(publish).toHaveBeenCalledWith(FILA_INGESTAO, {
      documentoId: servicoId,
      chaveArquivo: 'chave.pdf',
      nomeArquivo: 'manual.pdf',
      titulo: 'Manual',
      tipo: 'MANUAL',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
      descricao: null,
      autor: null,
      inicioVigencia: '2026-12-10',
      fimVigencia: null,
      tags: ['saude'],
      jobId,
      versao: 1,
    });
  });

  it('reenvia o mesmo original sem criar outro documento', async () => {
    const documento = {
      id: servicoId,
      ativo: true,
      chaveArquivo: 'chave.txt',
      nomeArquivo: 'manual.txt',
      titulo: 'Manual',
      tipo: 'MANUAL',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
    };
    const publish = vi.fn().mockResolvedValue('2-0');
    const criar = vi.fn();
    const service = serviceDe(
      {},
      {},
      { buscarGestao: vi.fn().mockResolvedValue(documento), criar },
      { publish },
    );
    expect(await service.reindexar(servicoId)).toEqual({
      documentoId: servicoId,
      jobId,
      versao: 1,
      situacao: 'ENFILEIRADO',
      repetido: false,
      mensagemId: '2-0',
    });
    expect(publish).toHaveBeenCalledWith(
      FILA_INGESTAO,
      expect.objectContaining({
        documentoId: servicoId,
        chaveArquivo: 'chave.txt',
        jobId,
        versao: 1,
      }),
    );
    expect(criar).not.toHaveBeenCalled();
  });

  it('não enfileira de novo enquanto a indexação está aberta', async () => {
    const publish = vi.fn();
    const service = serviceDe(
      {},
      {},
      {
        buscarGestao: vi.fn().mockResolvedValue({
          id: servicoId,
          ativo: true,
          chaveArquivo: 'chave.txt',
        }),
        abrirJob: vi.fn().mockResolvedValue({
          job: {
            id: jobId,
            documentoId: servicoId,
            versao: 2,
            situacao: 'PROCESSANDO',
          },
          novo: false,
        }),
      },
      { publish },
    );
    expect(await service.reindexar(servicoId)).toEqual({
      documentoId: servicoId,
      jobId,
      versao: 2,
      situacao: 'PROCESSANDO',
      repetido: true,
      mensagemId: null,
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('marca a tentativa como falha quando a fila recusa a reindexação', async () => {
    const marcarFalha = vi.fn().mockResolvedValue(undefined);
    const service = serviceDe(
      {},
      {},
      {
        buscarGestao: vi.fn().mockResolvedValue({
          id: servicoId,
          ativo: true,
          chaveArquivo: 'chave.txt',
          nomeArquivo: 'manual.txt',
          titulo: 'Manual',
          tipo: 'MANUAL',
          servicoId,
          modeloEmbedding: 'text-embedding-3-small',
        }),
        marcarFalha,
      },
      { publish: vi.fn().mockRejectedValue(new Error('redis')) },
    );
    await expect(service.reindexar(servicoId)).rejects.toMatchObject({
      status: 503,
    });
    expect(marcarFalha).toHaveBeenCalledWith(
      jobId,
      'FILA_INDISPONIVEL',
      'A indexação não foi enfileirada.',
    );
  });

  it('recusa reindexação de documento inativo', async () => {
    const publish = vi.fn();
    const service = serviceDe(
      {},
      {},
      { buscarGestao: vi.fn().mockResolvedValue({ ativo: false }) },
      { publish },
    );
    await expect(service.reindexar(servicoId)).rejects.toMatchObject({
      status: 422,
    });
    expect(publish).not.toHaveBeenCalled();
  });

  it('mantém o documento quando a fila não aceita a indexação', async () => {
    const gravar = vi
      .fn()
      .mockResolvedValue({ chave: 'chave.pdf', tamanho: 8 });
    const remover = vi.fn();
    const criar = vi.fn().mockResolvedValue({
      id: servicoId,
      chaveArquivo: 'chave.pdf',
      nomeArquivo: 'manual.pdf',
      titulo: 'Manual',
      tipo: 'MANUAL',
      servicoId,
      modeloEmbedding: 'text-embedding-3-small',
    });
    const service = serviceDe(
      { gravar, remover },
      { buscar: vi.fn().mockResolvedValue({ id: servicoId }) },
      { criar },
      { publish: vi.fn().mockRejectedValue(new Error('redis')) },
    );

    await expect(service.criar(dados, gestorId, arquivo())).rejects.toMatchObject({
      status: 503,
      message: 'O documento foi salvo, mas a indexação não foi enfileirada.',
    });
    expect(remover).not.toHaveBeenCalled();
  });
});

function serviceDe(
  arquivos: Partial<ArquivoService>,
  catalogo: Partial<CatalogoRepository> = {},
  documentos: Partial<DocumentoRepository> = {},
  fila: Partial<FilaService> = { publish: vi.fn().mockResolvedValue('1-0') },
) {
  return new DocumentoService(
    {
      abrirJob: vi.fn().mockResolvedValue(jobNovo),
      registrarFila: vi.fn().mockResolvedValue(undefined),
      marcarFalha: vi.fn().mockResolvedValue(undefined),
      ...documentos,
    } as DocumentoRepository,
    catalogo as CatalogoRepository,
    arquivos as ArquivoService,
    fila as FilaService,
  );
}
