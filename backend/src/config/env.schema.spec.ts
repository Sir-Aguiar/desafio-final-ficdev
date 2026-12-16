import { validateEnv } from './env.schema.js';

const banco = { DATABASE_URL: 'postgresql://localhost/teste' };
const jwt = {
  JWT_SECRET: 'segredo-exclusivo-dos-testes-KEV-03',
  JWT_EXPIRES_IN: '8h',
};

describe('validateEnv', () => {
  const email = {
    SMTP_URL: 'smtp://localhost:1025',
    MAIL_FROM: 'no-reply@example.test',
    APP_PUBLIC_URL: 'http://localhost:3000',
    SMTP_REQUIRE_TLS: 'false',
  };

  it('valida configuração completa de e-mail e permite Mailpit local sem TLS', () => {
    expect(
      validateEnv({
        ...banco,
        ...jwt,
        REDIS_URL: 'redis://localhost',
        ...email,
      }).SMTP_REQUIRE_TLS,
    ).toBe(false);
  });

  it.each([
    { MAIL_FROM: undefined },
    { APP_PUBLIC_URL: 'http://exemplo.org' },
    { APP_PUBLIC_URL: 'https://exemplo.org/caminho' },
    { APP_PUBLIC_URL: 'https://usuario:senha@exemplo.org' },
    { APP_PUBLIC_URL: 'invalido' },
    { SMTP_URL: 'smtp://smtp.exemplo.org:587' },
    { SMTP_URL: 'invalido' },
  ])(
    'rejeita configuração de e-mail incompleta ou insegura: %j',
    (alteracoes) => {
      expect(() =>
        validateEnv({
          ...banco,
          ...jwt,
          REDIS_URL: 'redis://localhost',
          ...email,
          ...alteracoes,
        }),
      ).toThrow();
    },
  );
  it('rejeita REDIS_URL ausente', () => {
    expect(() => validateEnv({})).toThrow(/REDIS_URL/);
  });

  it('rejeita REDIS_URL vazia', () => {
    expect(() => validateEnv({ REDIS_URL: '' })).toThrow(/REDIS_URL/);
  });

  it('devolve a URL com a porta HTTP padrão', () => {
    expect(
      validateEnv({ ...banco, ...jwt, REDIS_URL: 'redis://localhost:6379' }),
    ).toEqual({
      ...banco,
      CHATBOT_API_TOKEN: '',
      ...jwt,
      JWT_EXPIRES_IN: 28800,
      PORT: 3000,
      REDIS_URL: 'redis://localhost:6379',
      ACERVO_DIR: 'storage/acervo',
      SMTP_REQUIRE_TLS: true,
    });
  });

  it('lê a porta HTTP e a senha Redis separada da URL', () => {
    expect(
      validateEnv({
        ...banco,
        ...jwt,
        PORT: '3001',
        REDIS_URL: 'redis://redis-1:6379',
        REDIS_PASSWORD: 'teste:@/?%',
      }),
    ).toEqual({
      ...banco,
      CHATBOT_API_TOKEN: '',
      ...jwt,
      JWT_EXPIRES_IN: 28800,
      PORT: 3001,
      REDIS_URL: 'redis://redis-1:6379',
      REDIS_PASSWORD: 'teste:@/?%',
      ACERVO_DIR: 'storage/acervo',
      SMTP_REQUIRE_TLS: true,
    });
  });

  it('exige segredo e expiração JWT válidos', () => {
    const env = { ...banco, ...jwt, REDIS_URL: 'redis://localhost:6379' };
    expect(() => validateEnv({ ...env, JWT_SECRET: 'curto' })).toThrow(
      /JWT_SECRET/,
    );
    expect(() => validateEnv({ ...env, JWT_EXPIRES_IN: '0s' })).toThrow(
      /JWT_EXPIRES_IN/,
    );
    expect(() => validateEnv({ ...env, JWT_EXPIRES_IN: undefined })).toThrow(
      /JWT_EXPIRES_IN/,
    );
  });

  it.each(['', 'abc', '3.5', '65536'])('rejeita a porta HTTP %j', (PORT) => {
    expect(() =>
      validateEnv({ ...banco, PORT, REDIS_URL: 'redis://localhost:6379' }),
    ).toThrow(/PORT/);
  });

  it.each([undefined, '', 'https://localhost'])(
    'exige conexão PostgreSQL válida',
    (DATABASE_URL) => {
      expect(() =>
        validateEnv({ DATABASE_URL, REDIS_URL: 'redis://localhost' }),
      ).toThrow(/DATABASE_URL/);
    },
  );
});
