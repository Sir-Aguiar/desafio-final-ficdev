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
import { EmailService } from '../src/infra/email/email.service.js';
import { RecuperacaoFilaService } from '../src/infra/fila/recuperacao-fila.service.js';
import { RecuperacaoSenhaConsumer } from '../src/modules/auth/recuperacao-senha.consumer.js';
import { RecuperacaoSenhaRepository } from '../src/modules/auth/repositories/recuperacao-senha.repository.js';
import {
  hashToken,
  mensagemRecuperacao,
} from '../src/modules/auth/recuperacao-senha.service.js';
import { compare } from 'bcrypt';
import { WhatsappGestorService } from '../src/modules/chatbot/whatsapp-gestor.service.js';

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
    versaoSessao: 0,
  };
  const buscar = vi.fn();
  const buscarCredenciais = vi.fn();
  const consultarPagina = vi.fn();
  const whatsapp = {
    status: vi.fn(),
    conectar: vi.fn(),
    apagar: vi.fn(),
    cadastrarMeta: vi.fn(),
  };
  const pedidos = {
    registrar: vi.fn(),
    prepararEntrega: vi.fn(),
    tokenValido: vi.fn(),
    consumir: vi.fn(),
  };
  const fila = { verificarLimite: vi.fn(), publicar: vi.fn() };
  const email = { habilitado: true };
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
    consultarPagina.mockReset().mockResolvedValue({ usuarios: [], total: 0 });
    for (const operacao of Object.values(whatsapp))
      operacao.mockReset().mockResolvedValue({ ok: true });
    email.habilitado = true;
    pedidos.registrar.mockReset().mockResolvedValue(undefined);
    pedidos.tokenValido.mockReset().mockResolvedValue(true);
    pedidos.consumir.mockReset().mockResolvedValue(true);
    fila.verificarLimite.mockReset().mockResolvedValue(undefined);
    fila.publicar.mockReset().mockResolvedValue(undefined);
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue({})
      .overrideProvider(RecuperacaoSenhaRepository)
      .useValue(pedidos)
      .overrideProvider(RecuperacaoFilaService)
      .useValue(fila)
      .overrideProvider(EmailService)
      .useValue(email)
      .overrideProvider(RecuperacaoSenhaConsumer)
      .useValue({})
      .overrideProvider(UserRepository)
      .useValue({ buscar, buscarCredenciais, consultarPagina })
      .overrideProvider(WhatsappGestorService)
      .useValue(whatsapp)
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
    const { body } = await agente()
      .post('/auth/login')
      .send(credenciais)
      .expect(200);
    const token = body.accessToken as string;

    await agente()
      .get('/acervo/tipos')
      .auth(token, { type: 'bearer' })
      .expect(200);
    await agente()
      .get('/acervo/documentos?ativo=invalido')
      .auth(token, { type: 'bearer' })
      .expect(400);
  });

  it('consulta usuários com paginação e expõe somente os campos públicos', async () => {
    const usuario = {
      ...gestor,
      ativo: false,
      criadoEm: new Date('2026-12-16T12:00:00Z'),
      senhaHash: 'segredo',
      recuperacaoSenha: { tokenHash: 'segredo' },
    };
    consultarPagina.mockResolvedValue({ usuarios: [usuario], total: 12 });
    const token = await app.get(JwtService).signAsync({ id: gestor.id });
    const res = await agente()
      .get('/user?page=2&limit=10')
      .auth(token, { type: 'bearer' })
      .expect(200)
      .expect('Cache-Control', 'no-store');
    expect(consultarPagina).toHaveBeenCalledWith({ page: 2, limit: 10 });
    expect(res.body).toEqual({
      data: [
        {
          id: gestor.id,
          nome: gestor.nome,
          email: gestor.email,
          ativo: false,
          criadoEm: '2026-12-16T12:00:00.000Z',
        },
      ],
      total: 12,
      page: 2,
      limit: 10,
      totalPages: 2,
    });
  });

  it('usa a paginação padrão e devolve uma lista vazia', async () => {
    const token = await app.get(JwtService).signAsync({ id: gestor.id });
    const res = await agente()
      .get('/user')
      .auth(token, { type: 'bearer' })
      .expect(200);
    expect(consultarPagina).toHaveBeenCalledWith({ page: 1, limit: 10 });
    expect(res.body).toEqual({
      data: [],
      total: 0,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
  });

  it.each([
    'page=0',
    'page=-1',
    'page=abc',
    'page=1.5',
    'limit=101',
    'limit=0',
  ])('recusa paginação inválida: %s', async (query) => {
    const token = await app.get(JwtService).signAsync({ id: gestor.id });
    await agente()
      .get(`/user?${query}`)
      .auth(token, { type: 'bearer' })
      .expect(400);
    expect(consultarPagina).not.toHaveBeenCalled();
  });

  it('operadores diferentes têm o mesmo acesso à listagem e à configuração do WhatsApp', async () => {
    const outro = {
      ...gestor,
      id: '11111111-1111-4111-8111-111111111111',
      nome: 'Outro operador',
    };
    buscar.mockImplementation(async (id: string) =>
      id === outro.id ? outro : gestor,
    );
    for (const operador of [gestor, outro]) {
      const token = await app.get(JwtService).signAsync({ id: operador.id });
      await agente().get('/user').auth(token, { type: 'bearer' }).expect(200);
      await agente()
        .get('/gestor/whatsapp')
        .auth(token, { type: 'bearer' })
        .expect(200)
        .expect('Cache-Control', 'no-store');
    }
    expect(whatsapp.status).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['conectar', 'conectar'],
    ['apagar', 'apagar'],
    ['cadastro-meta', 'cadastrarMeta'],
  ] as const)('permite %s no WhatsApp com sessão', async (rota, metodo) => {
    const token = await app.get(JwtService).signAsync({ id: gestor.id });
    const dados = {
      code: 'codigo-de-teste',
      phoneNumberId: '123456',
      wabaId: '654321',
      coexistente: false,
    };
    await agente()
      .post(`/gestor/whatsapp/${rota}`)
      .auth(token, { type: 'bearer' })
      .send(dados)
      .expect(200)
      .expect('Cache-Control', 'no-store');
    if (metodo === 'cadastrarMeta')
      expect(whatsapp[metodo]).toHaveBeenCalledWith(dados);
    else expect(whatsapp[metodo]).toHaveBeenCalledOnce();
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
      versaoSessao: 0,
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

  it('solicita recuperação pública com mensagem genérica e fila sem e-mail ou token', async () => {
    const res = await agente()
      .post('/auth/recuperar-senha')
      .send({ email: ' ANA@SES.MT.GOV.BR ' })
      .expect(202)
      .expect('Cache-Control', 'no-store');
    expect(res.body).toEqual({ message: mensagemRecuperacao });
    expect(pedidos.registrar).toHaveBeenCalledWith(
      gestor.email,
      expect.any(String),
    );
    expect(fila.publicar).toHaveBeenCalledWith(
      pedidos.registrar.mock.calls[0][1],
    );
    expect(fila.verificarLimite).toHaveBeenCalledWith(
      'email',
      hashToken(gestor.email),
      3,
    );
    await agente()
      .post('/auth/recuperar-senha')
      .send({ email: 'desconhecido@example.org' })
      .expect(202);
  });

  it('não consulta o banco com e-mail inválido e não aceita pedido sem SMTP', async () => {
    await agente()
      .post('/auth/recuperar-senha')
      .send({ email: 'invalido' })
      .expect(400);
    expect(pedidos.registrar).not.toHaveBeenCalled();
    email.habilitado = false;
    await agente()
      .post('/auth/recuperar-senha')
      .send({ email: gestor.email })
      .expect(503);
    expect(pedidos.registrar).not.toHaveBeenCalled();
  });

  it('não confirma a solicitação se a publicação falhar e preserva o envelope de limites', async () => {
    const { ApplicationError } =
      await import('../src/common/errors/application-error.js');
    fila.publicar.mockRejectedValueOnce(
      new ApplicationError(503, 'Recuperação indisponível.'),
    );
    await agente()
      .post('/auth/recuperar-senha')
      .send({ email: gestor.email })
      .expect(503);
    fila.verificarLimite.mockRejectedValueOnce(
      new ApplicationError(429, 'Muitas tentativas.'),
    );
    const res = await agente()
      .post('/auth/recuperar-senha')
      .send({ email: gestor.email })
      .expect(429);
    expect(res.body).toEqual(
      erro(429, 'Muitas tentativas.', '/auth/recuperar-senha'),
    );
  });

  it.each([
    { senha: 'curta', confirmacaoSenha: 'curta' },
    { senha: 'nova-senha', confirmacaoSenha: 'diferente' },
    { senha: 'é'.repeat(37), confirmacaoSenha: 'é'.repeat(37) },
  ])(
    'rejeita senha inválida antes de consultar ou consumir o token',
    async (dados) => {
      await agente()
        .post('/auth/redefinir-senha')
        .send({ token: 'a'.repeat(64), ...dados })
        .expect(400);
      expect(pedidos.tokenValido).not.toHaveBeenCalled();
      expect(pedidos.consumir).not.toHaveBeenCalled();
    },
  );

  it('redefine sem autenticação, persiste hash bcrypt e devolve 204 sem JWT', async () => {
    const token = 'a'.repeat(64);
    const res = await agente()
      .post('/auth/redefinir-senha')
      .send({ token, senha: ' nova senha ', confirmacaoSenha: 'nova senha' })
      .expect(204)
      .expect('Cache-Control', 'no-store');
    expect(res.text).toBe('');
    expect(pedidos.consumir.mock.calls[0][0]).toBe(hashToken(token));
    expect(await compare('nova senha', pedidos.consumir.mock.calls[0][1])).toBe(
      true,
    );
  });

  it.each(['inexistente', 'concorrente'])(
    'usa o mesmo erro para token %s',
    async (caso) => {
      if (caso === 'inexistente')
        pedidos.tokenValido.mockResolvedValueOnce(false);
      else pedidos.consumir.mockResolvedValueOnce(false);
      const res = await agente()
        .post('/auth/redefinir-senha')
        .send({
          token: 'b'.repeat(64),
          senha: 'nova-senha',
          confirmacaoSenha: 'nova-senha',
        })
        .expect(400);
      expect(res.body.error.message).toBe(
        'Link inválido ou expirado. Solicite uma nova recuperação.',
      );
    },
  );

  it('revoga JWTs antigos e sem versão após redefinição, aceitando novo login', async () => {
    const jwt = app.get(JwtService);
    const antigo = jwt.sign({ id: gestor.id });
    await agente().get('/auth/me').auth(antigo, { type: 'bearer' }).expect(200);
    buscar.mockResolvedValue({ ...gestor, versaoSessao: 1 });
    await agente().get('/auth/me').auth(antigo, { type: 'bearer' }).expect(401);
    buscarCredenciais.mockResolvedValue({
      ...gestor,
      senhaHash,
      versaoSessao: 1,
    });
    const { body } = await agente()
      .post('/auth/login')
      .send(credenciais)
      .expect(200);
    await agente()
      .get('/auth/me')
      .auth(body.accessToken, { type: 'bearer' })
      .expect(200);
  });
});
