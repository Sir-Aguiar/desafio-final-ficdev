import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcrypt';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { RedisService } from './../src/infra/redis/redis.service.js';
import { PrismaService } from './../src/infra/prisma/prisma.service.js';
import { UserRepository } from '../src/modules/user/repositories/user.repository.js';

process.env.REDIS_URL ??= 'redis://127.0.0.1:6379';
process.env.DATABASE_URL ??= 'postgresql://localhost/teste';
process.env.JWT_SECRET = 'segredo-exclusivo-dos-testes-KEV-03';
process.env.JWT_EXPIRES_IN = '8h';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;
  let senhaHash: string;
  const gestor = {
    id: 'b2734cf1-74cd-4ebc-b43e-6d57a97fd087',
    email: 'ana@ses.mt.gov.br',
    nome: 'Ana Gestora de Teste',
    ativo: true,
  };
  const buscar = vi.fn();
  const buscarCredenciais = vi.fn();
  const credenciais = { email: gestor.email, senha: 'senha-local' };
  const agente = () => request(app.getHttpServer());
  const erro = (status: number, message: string, path: string) => ({
    error: {
      status,
      message,
      name: 'ApplicationError',
      path,
      timestamp: expect.any(String),
    },
  });

  beforeAll(async () => {
    senhaHash = await hash(credenciais.senha, 10);
  });

  beforeEach(async () => {
    buscar.mockReset().mockResolvedValue(gestor);
    buscarCredenciais.mockReset().mockResolvedValue({ ...gestor, senhaHash });
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(UserRepository)
      .useValue({ buscar, buscarCredenciais })
      .overrideProvider(RedisService)
      .useValue({
        client: {
          set: async () => 'OK',
          incr: async () => 1,
          del: async () => 1,
        },
        async onModuleDestroy() {
          return undefined;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('exige sessão no acervo e mantém a validação dos DTOs existentes', async () => {
    await agente().get('/acervo/tipos').expect(401);
    const { body } = await agente().post('/auth/login').send(credenciais).expect(200);
    const token = body.accessToken as string;

    await agente().get('/acervo/tipos').auth(token, { type: 'bearer' }).expect(200);
    await agente()
      .get('/acervo/documentos?ativo=invalido')
      .auth(token, { type: 'bearer' })
      .expect(400);
  });

  it.each([
    [{ email: ' ', senha: 'senha-local' }, 'Informe o e-mail.'],
    [
      { email: 'invalido', senha: 'senha-local' },
      'Informe um e-mail válido, como nome@ses.mt.gov.br.',
    ],
    [{ email: 'ana@ses.mt.gov.br', senha: ' ' }, 'Informe a senha.'],
    [{ email: 'ana@ses.mt.gov.br' }, 'Informe a senha.'],
  ])(
    'valida o corpo de login antes de consultar o banco',
    async (corpo, mensagem) => {
      const res = await agente().post('/auth/login').send(corpo).expect(400);
      expect(res.body).toEqual(erro(400, mensagem, '/auth/login'));
      expect(buscarCredenciais).not.toHaveBeenCalled();
    },
  );

  it('ignora campos extras e devolve apenas o token, com a expiração configurada', async () => {
    const { body } = await agente()
      .post('/auth/login')
      .send({
        email: ' ANA@SES.MT.GOV.BR ',
        senha: ' senha-local ',
        lembrar: true,
        nome: 'Nome recebido no corpo',
        dataNascimento: '1990-12-31',
        ativo: false,
      })
      .expect(200)
      .expect('Cache-Control', 'no-store');

    expect(buscarCredenciais).toHaveBeenCalledWith('ANA@SES.MT.GOV.BR');
    expect(body).toEqual({ accessToken: expect.any(String) });
    const payload = app
      .get(JwtService)
      .verify<{ iat: number; exp: number }>(body.accessToken);
    expect(payload).toEqual({
      id: gestor.id,
      email: gestor.email,
      nome: gestor.nome,
      iat: expect.any(Number),
      exp: expect.any(Number),
    });
    expect(payload.exp - payload.iat).toBe(8 * 3600);
  });

  it('responde igual para senha errada, e-mail desconhecido e gestor inativo', async () => {
    const esperado = erro(401, 'E-mail ou senha inválidos.', '/auth/login');
    const res = await agente()
      .post('/auth/login')
      .send({ ...credenciais, senha: 'errada' })
      .expect(401);
    expect(res.body).toEqual(esperado);
    buscarCredenciais.mockResolvedValueOnce(null);
    const desconhecido = await agente()
      .post('/auth/login')
      .send({ ...credenciais, email: 'outro@example.invalid' })
      .expect(401);
    expect(desconhecido.body).toEqual(esperado);
    buscarCredenciais.mockResolvedValueOnce({
      ...gestor,
      senhaHash,
      ativo: false,
    });
    const inativo = await agente()
      .post('/auth/login')
      .send(credenciais)
      .expect(401);
    expect(inativo.body).toEqual(esperado);
  });

  it('relê o gestor e recusa sessões de gestores removidos ou desativados', async () => {
    const { body } = await agente()
      .post('/auth/login')
      .send(credenciais)
      .expect(200);
    const sessao = () =>
      agente().get('/auth/me').auth(body.accessToken, { type: 'bearer' });
    buscar.mockResolvedValueOnce({ ...gestor, nome: 'Nome atualizado' });
    const res = await sessao().expect(200).expect('Cache-Control', 'no-store');
    expect(res.body).toEqual({
      id: gestor.id,
      email: gestor.email,
      nome: 'Nome atualizado',
    });
    expect(buscar).toHaveBeenCalledWith(gestor.id);
    const esperado = erro(401, 'Sessão inválida. Entre de novo.', '/auth/me');
    buscar.mockResolvedValueOnce(null);
    expect((await sessao().expect(401)).body).toEqual(esperado);
    buscar.mockResolvedValueOnce({ ...gestor, ativo: false });
    expect((await sessao().expect(401)).body).toEqual(esperado);
  });

  it('recusa token ausente, malformado, com assinatura inválida ou expirado', async () => {
    const esperado = erro(401, 'Sessão inválida. Entre de novo.', '/auth/me');
    const jwt = app.get(JwtService);
    const expirado = jwt.sign({ id: gestor.id }, { expiresIn: -1 });
    const assinaturaInvalida = jwt.sign(
      { id: gestor.id },
      { secret: 'outro segredo' },
    );
    expect((await agente().get('/auth/me').expect(401)).body).toEqual(esperado);
    for (const token of ['invalido', assinaturaInvalida, expirado]) {
      const res = await agente()
        .get('/auth/me')
        .auth(token, { type: 'bearer' })
        .expect(401);
      expect(res.body).toEqual(esperado);
    }
    expect(buscar).not.toHaveBeenCalled();
  });

  it('mantém a verificação do webhook sem exigir um JWT de gestor', async () => {
    await agente().get('/webhooks/whatsapp').expect(403);
  });

  afterEach(async () => {
    await app.close();
  });
});
