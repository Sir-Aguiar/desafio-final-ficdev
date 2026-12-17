import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { ApplicationErrorFilter } from '../../common/filters/application-error.filter.js';
import { ZodValidationFilter } from '../../common/filters/zod-validation.filter.js';
import { ArquivoService } from '../../infra/arquivos/arquivo.service.js';
import { FilaService } from '../../infra/fila/fila.service.js';
import { CatalogoRepository } from '../catalogo/repositories/catalogo.repository.js';
import { DocumentoController } from './documento.controller.js';
import { DocumentoService } from './documento.service.js';
import { DocumentoRepository } from './repositories/documento.repository.js';

const servicoId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';
const gestor = {
  id: '3f2b8c1a-5d4e-4f6a-9b7c-2e1d0a9f8b7c',
  email: 'ana@ses.mt.gov.br',
  nome: 'Ana',
};

describe('POST /acervo/documentos', () => {
  let app: INestApplication<App>;
  const gravar = vi.fn();
  const remover = vi.fn();
  const abrir = vi.fn();
  const buscarServico = vi.fn();
  const listarAtivos = vi.fn();
  const criar = vi.fn();
  const listar = vi.fn();
  const buscar = vi.fn();
  const buscarGestao = vi.fn();
  const listarTrechos = vi.fn();
  const abrirJob = vi.fn();
  const registrarFila = vi.fn();
  const marcarFalha = vi.fn();

  beforeEach(async () => {
    gravar.mockReset();
    remover.mockReset();
    abrir.mockReset();
    buscarServico.mockReset();
    listarAtivos.mockReset();
    criar.mockReset();
    listar.mockReset();
    buscar.mockReset();
    buscarGestao.mockReset();
    listarTrechos.mockReset();
    abrirJob.mockReset();
    registrarFila.mockReset();
    marcarFalha.mockReset();
    abrirJob.mockResolvedValue({
      job: {
        id: '11111111-1111-4111-8111-111111111111',
        documentoId: servicoId,
        versao: 1,
        situacao: 'ENFILEIRADO',
      },
      novo: true,
    });

    const modulo = await Test.createTestingModule({
      controllers: [DocumentoController],
      providers: [
        DocumentoService,
        {
          provide: DocumentoRepository,
          useValue: {
            criar,
            listar,
            buscar,
            buscarGestao,
            listarTrechos,
            abrirJob,
            registrarFila,
            marcarFalha,
          },
        },
        {
          provide: CatalogoRepository,
          useValue: { buscar: buscarServico, listarAtivos },
        },
        {
          provide: ArquivoService,
          useValue: { gravar, remover, abrir },
        },
        {
          provide: FilaService,
          useValue: { publish: vi.fn().mockResolvedValue('1-0') },
        },
      ],
    }).compile();

    app = modulo.createNestApplication();
    app.use((req: { user?: unknown }, _res: unknown, next: () => void) => {
      req.user = gestor;
      next();
    });
    app.useGlobalPipes(new ZodValidationPipe());
    app.useGlobalFilters(
      new ZodValidationFilter(),
      new ApplicationErrorFilter(),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  it('lista tipos e serviços ativos', async () => {
    listarAtivos.mockResolvedValue([{ id: servicoId, nome: 'Vacinação' }]);

    const tipos = await request(app.getHttpServer())
      .get('/acervo/tipos')
      .expect(200);
    const servicos = await request(app.getHttpServer())
      .get('/acervo/servicos')
      .expect(200);

    expect(tipos.body).toEqual(
      expect.arrayContaining([{ id: 'MANUAL', nome: 'Manual' }]),
    );
    expect(servicos.body).toEqual([{ id: servicoId, nome: 'Vacinação' }]);
  });

  it('cadastra o arquivo e os metadados', async () => {
    buscarServico.mockResolvedValue({ id: servicoId });
    gravar.mockResolvedValue({ chave: 'chave.pdf', tamanho: 8 });
    criar.mockResolvedValue({ id: servicoId, titulo: 'Manual' });

    const resposta = await request(app.getHttpServer())
      .post('/acervo/documentos')
      .field('titulo', ' Manual ')
      .field('tipo', 'MANUAL')
      .field('servico', servicoId)
      .field('modelo', 'text-embedding-3-small')
      .attach('arquivo', Buffer.from('conteudo'), 'manual.pdf')
      .expect(201);

    expect(gravar).toHaveBeenCalled();
    expect(criar).toHaveBeenCalledWith(
      expect.objectContaining({
        titulo: 'Manual',
        tipo: 'MANUAL',
        servicoId,
        cadastradoPorId: gestor.id,
        chaveArquivo: 'chave.pdf',
        nomeArquivo: 'manual.pdf',
      }),
    );
    expect(resposta.body).toMatchObject({ id: servicoId, titulo: 'Manual' });
  });

  it('recusa envio sem arquivo', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/acervo/documentos')
      .field('titulo', 'Manual')
      .field('tipo', 'MANUAL')
      .field('servico', servicoId)
      .field('modelo', 'text-embedding-3-small')
      .expect(400);

    expect(gravar).not.toHaveBeenCalled();
    expect(resposta.body.error.message).toBe('Escolha um arquivo.');
  });

  it('recusa extensão fora do acervo', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/acervo/documentos')
      .field('titulo', 'Manual')
      .field('tipo', 'MANUAL')
      .field('servico', servicoId)
      .field('modelo', 'text-embedding-3-small')
      .attach('arquivo', Buffer.from('conteudo'), 'virus.exe')
      .expect(400);

    expect(gravar).not.toHaveBeenCalled();
    expect(resposta.body.error.message).toBe(
      'Escolha um PDF, DOCX, CSV, XLSX, TXT ou Markdown.',
    );
  });

  it('responde ausência do serviço antes de gravar', async () => {
    buscarServico.mockResolvedValue(null);

    const resposta = await request(app.getHttpServer())
      .post('/acervo/documentos')
      .field('titulo', 'Manual')
      .field('tipo', 'MANUAL')
      .field('servico', servicoId)
      .field('modelo', 'text-embedding-3-small')
      .attach('arquivo', Buffer.from('conteudo'), 'manual.pdf')
      .expect(404);

    expect(gravar).not.toHaveBeenCalled();
    expect(resposta.body.error.message).toBe('Serviço não encontrado.');
  });

  it('apaga o arquivo quando a persistência falha', async () => {
    buscarServico.mockResolvedValue({ id: servicoId });
    gravar.mockResolvedValue({ chave: 'chave.pdf', tamanho: 8 });
    remover.mockResolvedValue(undefined);
    criar.mockRejectedValue(new Error('falha'));

    await request(app.getHttpServer())
      .post('/acervo/documentos')
      .field('titulo', 'Manual')
      .field('tipo', 'MANUAL')
      .field('servico', servicoId)
      .field('modelo', 'text-embedding-3-small')
      .attach('arquivo', Buffer.from('conteudo'), 'manual.pdf')
      .expect(500);

    expect(remover).toHaveBeenCalledWith('chave.pdf');
  });

  it('lista documentos pela busca e informa a indexação', async () => {
    listar.mockResolvedValue({
      documentos: [
        { id: servicoId, titulo: 'Manual', trechos: 0, indexado: false },
        { id: servicoId, titulo: 'Norma', trechos: 3, indexado: true },
      ],
      total: 2,
    });

    const resposta = await request(app.getHttpServer())
      .get('/acervo/documentos')
      .query({ search: ' manual ' })
      .expect(200);

    expect(listar).toHaveBeenCalledWith(
      expect.objectContaining({ search: 'manual', page: 1, limit: 10 }),
    );
    expect(resposta.body.data).toEqual([
      expect.objectContaining({ trechos: 0, indexado: false }),
      expect.objectContaining({ trechos: 3, indexado: true }),
    ]);
    expect(JSON.stringify(resposta.body)).not.toContain('embeddingPequeno');
    expect(JSON.stringify(resposta.body)).not.toContain('embeddingGrande');
  });

  it('lista os trechos do documento sem os vetores', async () => {
    buscar.mockResolvedValue({ id: servicoId });
    listarTrechos.mockResolvedValue({
      trechos: [
        {
          indice: 0,
          conteudo: 'Texto do acervo',
          modeloEmbedding: 'text-embedding-3-small',
          criadoEm: new Date('2026-12-15T12:00:00.000Z'),
        },
      ],
      total: 1,
    });

    const resposta = await request(app.getHttpServer())
      .get(`/acervo/documentos/${servicoId}/trechos`)
      .expect(200);

    expect(resposta.body.data).toEqual([
      {
        indice: 0,
        conteudo: 'Texto do acervo',
        modeloEmbedding: 'text-embedding-3-small',
        criadoEm: '2026-12-15T12:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(resposta.body)).not.toContain('embeddingPequeno');
    expect(JSON.stringify(resposta.body)).not.toContain('embeddingGrande');
  });

  it('responde ausência ao listar trechos de documento inexistente', async () => {
    buscar.mockResolvedValue(null);

    const resposta = await request(app.getHttpServer())
      .get(`/acervo/documentos/${servicoId}/trechos`)
      .expect(404);

    expect(listarTrechos).not.toHaveBeenCalled();
    expect(resposta.body.error.message).toBe('Documento não encontrado.');
  });
});
