import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ZodValidationPipe } from 'nestjs-zod';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { ApplicationError } from '../../common/errors/application-error.js';
import { ApplicationErrorFilter } from '../../common/filters/application-error.filter.js';
import { ZodValidationFilter } from '../../common/filters/zod-validation.filter.js';
import { CatalogoController } from './catalogo.controller.js';
import { CatalogoService } from './catalogo.service.js';
import { CatalogoRepository } from './repositories/catalogo.repository.js';
import { RequisitoRepository } from './repositories/requisito.repository.js';

const servicoId = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

describe('POST /catalogo/servicos', () => {
  let app: INestApplication<App>;
  const criar = vi.fn();
  const listar = vi.fn();
  const buscar = vi.fn();
  const editar = vi.fn();
  const configurarCategoria = vi.fn();
  const criarRequisito = vi.fn();
  const listarRequisitos = vi.fn();
  const buscarRequisito = vi.fn();
  const editarRequisito = vi.fn();

  beforeEach(async () => {
    criar.mockReset();
    listar.mockReset();
    buscar.mockReset();
    editar.mockReset();
    configurarCategoria.mockReset();
    criarRequisito.mockReset();
    listarRequisitos.mockReset();
    buscarRequisito.mockReset();
    editarRequisito.mockReset();
    const modulo = await Test.createTestingModule({
      controllers: [CatalogoController],
      providers: [
        CatalogoService,
        {
          provide: CatalogoRepository,
          useValue: { criar, listar, buscar, editar, configurarCategoria },
        },
        {
          provide: RequisitoRepository,
          useValue: {
            criar: criarRequisito,
            listar: listarRequisitos,
            buscar: buscarRequisito,
            editar: editarRequisito,
          },
        },
      ],
    }).compile();

    app = modulo.createNestApplication();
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

  it('cadastra um serviço com código, nome e descrição', async () => {
    const corpo = {
      codigo: ' ses11 ',
      nome: '  Novo serviço  ',
      descricao: ' Orientação administrativa. ',
    };
    const gravadoEm = '2026-12-14T23:26:00.000Z';
    criar.mockResolvedValue({
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
      codigo: 'ses11',
      nome: 'Novo serviço',
      descricao: 'Orientação administrativa.',
      ativo: true,
      criadoEm: new Date(gravadoEm),
      atualizadoEm: new Date(gravadoEm),
    });

    const resposta = await request(app.getHttpServer())
      .post('/catalogo/servicos')
      .send(corpo)
      .expect(201);

    expect(criar).toHaveBeenCalledWith({
      codigo: 'ses11',
      nome: 'Novo serviço',
      descricao: 'Orientação administrativa.',
    });
    expect(resposta.body).toEqual({
      id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
      codigo: 'ses11',
      nome: 'Novo serviço',
      descricao: 'Orientação administrativa.',
      ativo: true,
      criadoEm: gravadoEm,
      atualizadoEm: gravadoEm,
    });
  });

  it('recusa corpo inválido antes de gravar', async () => {
    const resposta = await request(app.getHttpServer())
      .post('/catalogo/servicos')
      .send({ codigo: ' ', nome: 'ab', extra: true })
      .expect(400);

    expect(criar).not.toHaveBeenCalled();
    expect(resposta.body).toEqual({
      statusCode: 400,
      message: 'Validation failed',
      errors: [
        {
          code: 'too_small',
          path: ['codigo'],
          message: 'Informe o código do serviço.',
        },
        {
          code: 'too_small',
          path: ['nome'],
          message: 'O nome deve ter ao menos 3 caracteres.',
        },
        {
          code: 'invalid_type',
          path: ['descricao'],
          message: 'Informe a descrição do serviço.',
        },
        {
          code: 'unrecognized_keys',
          path: ['extra'],
          message: 'Campo não reconhecido.',
        },
      ],
    });
  });

  it('responde conflito quando o código já existe', async () => {
    criar.mockRejectedValue(new ApplicationError(409, 'Registro duplicado.'));

    const resposta = await request(app.getHttpServer())
      .post('/catalogo/servicos')
      .send({
        codigo: 'SES01',
        nome: 'Medicamentos',
        descricao: 'Já cadastrado.',
      })
      .expect(409);

    expect(resposta.body.error).toMatchObject({
      status: 409,
      message: 'Já existe um serviço com este código.',
      name: 'ApplicationError',
      path: '/catalogo/servicos',
    });
  });

  it('responde falha de persistência quando o erro não é código duplicado', async () => {
    criar.mockRejectedValue(
      new ApplicationError(404, 'Registro não encontrado.'),
    );

    const resposta = await request(app.getHttpServer())
      .post('/catalogo/servicos')
      .send({
        codigo: 'SES11',
        nome: 'Novo serviço',
        descricao: 'Orientação administrativa.',
      })
      .expect(500);

    expect(resposta.body.error).toMatchObject({
      status: 500,
      message: 'Falha de persistência.',
      name: 'ApplicationError',
      path: '/catalogo/servicos',
    });
  });

  it('lista serviços filtrados, ordenados e paginados', async () => {
    const gravadoEm = '2026-12-15T12:00:00.000Z';
    listar.mockResolvedValue({
      servicos: [
        {
          id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
          codigo: 'SES11',
          nome: 'Vacinação',
          descricao: 'Campanha anual.',
          ativo: true,
          criadoEm: new Date(gravadoEm),
          atualizadoEm: new Date(gravadoEm),
        },
      ],
      total: 12,
    });

    const resposta = await request(app.getHttpServer())
      .get('/catalogo/servicos')
      .query({
        search: ' vacina ',
        ativo: 'true',
        sort: 'nome',
        order: 'asc',
        page: '2',
        limit: '5',
      })
      .expect(200);

    expect(listar).toHaveBeenCalledWith({
      search: 'vacina',
      ativo: true,
      sort: 'nome',
      order: 'asc',
      page: 2,
      limit: 5,
    });
    expect(resposta.body).toEqual({
      data: [
        {
          id: '7c9e6679-7425-40de-944b-e07fc1f90ae7',
          codigo: 'SES11',
          nome: 'Vacinação',
          descricao: 'Campanha anual.',
          ativo: true,
          criadoEm: gravadoEm,
          atualizadoEm: gravadoEm,
        },
      ],
      total: 12,
      page: 2,
      limit: 5,
      totalPages: 3,
    });
  });

  it('usa a primeira página, dez itens e a ordem padrão', async () => {
    listar.mockResolvedValue({ servicos: [], total: 0 });

    const resposta = await request(app.getHttpServer())
      .get('/catalogo/servicos')
      .expect(200);

    expect(listar).toHaveBeenCalledWith({
      search: undefined,
      ativo: undefined,
      sort: 'criadoEm',
      order: 'desc',
      page: 1,
      limit: 10,
    });
    expect(resposta.body).toMatchObject({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
  });

  it('recusa filtro inválido antes de consultar', async () => {
    const resposta = await request(app.getHttpServer())
      .get('/catalogo/servicos')
      .query({
        page: '0',
        limit: '101',
        sort: 'id',
        order: 'cima',
        ativo: 'sim',
      })
      .expect(400);

    expect(listar).not.toHaveBeenCalled();
    expect(resposta.body.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: ['page'] }),
        expect.objectContaining({ path: ['limit'] }),
        expect.objectContaining({ path: ['sort'] }),
        expect.objectContaining({ path: ['order'] }),
        expect.objectContaining({ path: ['ativo'] }),
      ]),
    );
  });

  it('busca o serviço e os vínculos', async () => {
    buscar.mockResolvedValue({
      id: servicoId,
      codigo: 'SES11',
      nome: 'Vacinação',
      descricao: 'Campanha anual.',
      ativo: true,
      categorias: [],
    });

    const resposta = await request(app.getHttpServer())
      .get(`/catalogo/servicos/${servicoId}`)
      .expect(200);

    expect(buscar).toHaveBeenCalledWith(servicoId);
    expect(resposta.body).toMatchObject({ id: servicoId, categorias: [] });
  });

  it('responde ausência na busca do serviço', async () => {
    buscar.mockResolvedValue(null);

    const resposta = await request(app.getHttpServer())
      .get(`/catalogo/servicos/${servicoId}`)
      .expect(404);

    expect(resposta.body.error.message).toBe('Serviço não encontrado.');
  });

  it('edita nome e situação do serviço', async () => {
    editar.mockResolvedValue({
      id: servicoId,
      codigo: 'SES11',
      nome: 'Vacinação',
      descricao: 'Campanha anual.',
      ativo: false,
    });

    await request(app.getHttpServer())
      .patch(`/catalogo/servicos/${servicoId}`)
      .send({ nome: 'Vacinação', ativo: false })
      .expect(200);

    expect(editar).toHaveBeenCalledWith(servicoId, {
      nome: 'Vacinação',
      ativo: false,
    });
  });

  it('recusa edição sem campos e com código', async () => {
    await request(app.getHttpServer())
      .patch(`/catalogo/servicos/${servicoId}`)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/catalogo/servicos/${servicoId}`)
      .send({ codigo: 'SES12' })
      .expect(400);

    expect(editar).not.toHaveBeenCalled();
  });

  it('configura o vínculo de categoria', async () => {
    buscar.mockResolvedValue({ id: servicoId });
    configurarCategoria.mockResolvedValue({
      id: servicoId,
      servicoId,
      categoriaCodigo: 'ORIENTACOES',
      ativo: true,
      acoesHabilitadas: ['ORIENTAR'],
    });

    const resposta = await request(app.getHttpServer())
      .put(`/catalogo/servicos/${servicoId}/categorias/ORIENTACOES`)
      .send({ ativo: true, acoes: ['ORIENTAR'] })
      .expect(200);

    expect(configurarCategoria).toHaveBeenCalledWith({
      servicoId,
      categoria: 'ORIENTACOES',
      ativo: true,
      acoes: ['ORIENTAR'],
    });
    expect(resposta.body.acoesHabilitadas).toEqual(['ORIENTAR']);
  });

  it('recusa categoria desconhecida', async () => {
    await request(app.getHttpServer())
      .put(`/catalogo/servicos/${servicoId}/categorias/OUTRA`)
      .send({ ativo: true, acoes: [] })
      .expect(400);

    expect(configurarCategoria).not.toHaveBeenCalled();
  });

  it('cadastra e lista requisitos do serviço', async () => {
    buscar.mockResolvedValue({ id: servicoId });
    criarRequisito.mockResolvedValue({
      id: servicoId,
      servicoId,
      codigo: 'RG',
      nome: 'Documento de identidade',
      obrigatorio: true,
      ativo: true,
    });
    listarRequisitos.mockResolvedValue({
      requisitos: [
        {
          id: servicoId,
          servicoId,
          codigo: 'RG',
          nome: 'Documento de identidade',
          obrigatorio: true,
          ativo: true,
        },
      ],
      total: 1,
    });

    await request(app.getHttpServer())
      .post(`/catalogo/servicos/${servicoId}/requisitos`)
      .send({ codigo: ' RG ', nome: ' Documento de identidade ' })
      .expect(201);

    expect(criarRequisito).toHaveBeenCalledWith({
      servicoId,
      codigo: 'RG',
      nome: 'Documento de identidade',
      obrigatorio: true,
    });

    const resposta = await request(app.getHttpServer())
      .get(`/catalogo/servicos/${servicoId}/requisitos`)
      .expect(200);

    expect(resposta.body).toMatchObject({ total: 1, page: 1, limit: 10 });
  });

  it('edita o requisito e responde ausência', async () => {
    buscar.mockResolvedValue({ id: servicoId });
    editarRequisito.mockResolvedValue(null);

    const resposta = await request(app.getHttpServer())
      .patch(`/catalogo/servicos/${servicoId}/requisitos/${servicoId}`)
      .send({ ativo: false })
      .expect(404);

    expect(resposta.body.error.message).toBe('Requisito não encontrado.');
  });
});
