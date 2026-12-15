import { validateEnv } from './env.schema.js';

const banco = { DATABASE_URL: 'postgresql://localhost/teste' };

describe('validateEnv', () => {
  it('rejeita REDIS_URL ausente', () => {
    expect(() => validateEnv({})).toThrow(/REDIS_URL/);
  });

  it('rejeita REDIS_URL vazia', () => {
    expect(() => validateEnv({ REDIS_URL: '' })).toThrow(/REDIS_URL/);
  });

  it('devolve a URL com a porta HTTP padrão', () => {
    expect(
      validateEnv({ ...banco, REDIS_URL: 'redis://localhost:6379' }),
    ).toEqual({
      ...banco,
      CHATBOT_API_TOKEN: '',
      PORT: 3000,
      REDIS_URL: 'redis://localhost:6379',
      ACERVO_DIR: 'storage/acervo',
    });
  });

  it('lê a porta HTTP e a senha Redis separada da URL', () => {
    expect(
      validateEnv({
        ...banco,
        PORT: '3001',
        REDIS_URL: 'redis://redis-1:6379',
        REDIS_PASSWORD: 'teste:@/?%',
      }),
    ).toEqual({
      ...banco,
      CHATBOT_API_TOKEN: '',
      PORT: 3001,
      REDIS_URL: 'redis://redis-1:6379',
      REDIS_PASSWORD: 'teste:@/?%',
      ACERVO_DIR: 'storage/acervo',
    });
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
