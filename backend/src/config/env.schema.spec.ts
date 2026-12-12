import { validateEnv } from './env.schema.js';

describe('validateEnv', () => {
  it('rejeita REDIS_URL ausente', () => {
    expect(() => validateEnv({})).toThrow(/REDIS_URL/);
  });

  it('rejeita REDIS_URL vazia', () => {
    expect(() => validateEnv({ REDIS_URL: '' })).toThrow(/REDIS_URL/);
  });

  it('devolve a URL com a porta HTTP padrão', () => {
    expect(validateEnv({ REDIS_URL: 'redis://localhost:6379' })).toEqual({
      PORT: 3000,
      REDIS_URL: 'redis://localhost:6379',
    });
  });

  it('lê a porta HTTP e a senha Redis separada da URL', () => {
    expect(
      validateEnv({
        PORT: '3001',
        REDIS_URL: 'redis://redis-1:6379',
        REDIS_PASSWORD: 'teste:@/?%',
      }),
    ).toEqual({
      PORT: 3001,
      REDIS_URL: 'redis://redis-1:6379',
      REDIS_PASSWORD: 'teste:@/?%',
    });
  });

  it.each(['', 'abc', '3.5', '65536'])('rejeita a porta HTTP %j', (PORT) => {
    expect(() =>
      validateEnv({ PORT, REDIS_URL: 'redis://localhost:6379' }),
    ).toThrow(/PORT/);
  });
});
