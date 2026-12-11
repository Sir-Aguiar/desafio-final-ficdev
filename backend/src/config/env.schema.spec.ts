import { validateEnv } from './env.schema.js';

describe('validateEnv', () => {
  it('rejeita REDIS_URL ausente', () => {
    expect(() => validateEnv({})).toThrow(/REDIS_URL/);
  });

  it('rejeita REDIS_URL vazia', () => {
    expect(() => validateEnv({ REDIS_URL: '' })).toThrow(/REDIS_URL/);
  });

  it('devolve a URL quando ela existe', () => {
    expect(validateEnv({ REDIS_URL: 'redis://localhost:6379' })).toEqual({
      REDIS_URL: 'redis://localhost:6379',
    });
  });
});
