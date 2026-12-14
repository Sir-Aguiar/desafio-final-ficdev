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

describe('POST /catalogo/servicos', () => {
  let app: INestApplication<App>;
  const criar = vi.fn();

  beforeEach(async () => {
    criar.mockReset();
    const modulo = await Test.createTestingModule({
      controllers: [CatalogoController],
      providers: [
        CatalogoService,
        { provide: CatalogoRepository, useValue: { criar } },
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
});
