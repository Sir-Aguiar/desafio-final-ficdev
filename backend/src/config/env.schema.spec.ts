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
      ANEXOS_DIR: 'storage/anexos',
      SMTP_REQUIRE_TLS: true,
      TRILHA_ATIVA: true,
      CPF_CHAVE_VERSAO: 1,
      OPENAI_BASE_URL: 'https://api.openai.com/v1',
      OPENAI_MODELO: 'gpt-4.1-mini',
      OPENAI_PRECO_ENTRADA: 0.40,
      OPENAI_PRECO_SAIDA: 1.60,
      OPENAI_TRANSCRICAO_MODELO: 'gpt-4o-mini-transcribe',
      OPENAI_TRANSCRICAO_PRECO_ENTRADA: 1.25,
      OPENAI_TRANSCRICAO_PRECO_SAIDA: 5.0,
      RAG_DISTANCIA_MAXIMA: 0.6,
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
      ANEXOS_DIR: 'storage/anexos',
      SMTP_REQUIRE_TLS: true,
      TRILHA_ATIVA: true,
      CPF_CHAVE_VERSAO: 1,
      OPENAI_BASE_URL: 'https://api.openai.com/v1',
      OPENAI_MODELO: 'gpt-4.1-mini',
      OPENAI_PRECO_ENTRADA: 0.40,
      OPENAI_PRECO_SAIDA: 1.60,
      OPENAI_TRANSCRICAO_MODELO: 'gpt-4o-mini-transcribe',
      OPENAI_TRANSCRICAO_PRECO_ENTRADA: 1.25,
      OPENAI_TRANSCRICAO_PRECO_SAIDA: 5.0,
      RAG_DISTANCIA_MAXIMA: 0.6,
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

  it('aceita a chave da OpenAI e a distância máxima da busca', () => {
    expect(
      validateEnv({
        ...banco,
        ...jwt,
        REDIS_URL: 'redis://localhost:6379',
        OPENAI_API_KEY: 'sk-teste',
        OPENAI_BASE_URL: 'http://127.0.0.1:9/v1',
        RAG_DISTANCIA_MAXIMA: '0.4',
      }),
    ).toMatchObject({
      OPENAI_API_KEY: 'sk-teste',
      OPENAI_BASE_URL: 'http://127.0.0.1:9/v1',
      RAG_DISTANCIA_MAXIMA: 0.4,
    });
  });

  it.each(['', undefined])(
    'trata chave vazia como ausente e aplica os padrões da busca (%j)',
    (OPENAI_API_KEY) => {
      const env = validateEnv({
        ...banco,
        ...jwt,
        REDIS_URL: 'redis://localhost:6379',
        OPENAI_API_KEY,
        OPENAI_BASE_URL: '',
        RAG_DISTANCIA_MAXIMA: '',
      });
      expect(env.OPENAI_API_KEY).toBeUndefined();
      expect(env.OPENAI_BASE_URL).toBe('https://api.openai.com/v1');
      expect(env.RAG_DISTANCIA_MAXIMA).toBe(0.6);
    },
  );

  it.each(['-1', '2.1', 'abc', '1,5'])(
    'rejeita a distância máxima %j',
    (RAG_DISTANCIA_MAXIMA) => {
      expect(() =>
        validateEnv({
          ...banco,
          ...jwt,
          REDIS_URL: 'redis://localhost:6379',
          RAG_DISTANCIA_MAXIMA,
        }),
      ).toThrow(/RAG_DISTANCIA_MAXIMA/);
    },
  );

  it('rejeita OPENAI_BASE_URL inválida', () => {
    expect(() =>
      validateEnv({
        ...banco,
        ...jwt,
        REDIS_URL: 'redis://localhost:6379',
        OPENAI_BASE_URL: 'ftp://openai.example',
      }),
    ).toThrow(/OPENAI_BASE_URL/);
  });

  describe('chaves do CPF (Parte 11)', () => {
    const base = {
      ...banco,
      ...jwt,
      REDIS_URL: 'redis://localhost:6379',
    };
    const chave = 'a'.repeat(64);
    const hmac = 'b'.repeat(40);

    it('sem as chaves, fora de produção, o boot vale (usa chaves de teste)', () => {
      expect(validateEnv(base).CPF_CHAVE).toBeUndefined();
      expect(validateEnv({ ...base, NODE_ENV: 'test' }).CPF_CHAVE).toBeUndefined();
    });

    it.each([
      [{ CPF_HMAC_CHAVE: hmac }, /CPF_CHAVE/],
      [{ CPF_CHAVE: chave }, /CPF_HMAC_CHAVE/],
      [{}, /CPF_CHAVE/],
    ])('em produção, chave ausente derruba o boot com erro claro: %j', (chaves, erro) => {
      expect(() =>
        validateEnv({ ...base, NODE_ENV: 'production', ...chaves }),
      ).toThrow(erro);
    });

    it('em produção, com as duas chaves, sobe', () => {
      const env = validateEnv({
        ...base,
        NODE_ENV: 'production',
        CPF_CHAVE: chave,
        CPF_HMAC_CHAVE: hmac,
        CPF_CHAVE_VERSAO: '2',
      });
      expect(env.CPF_CHAVE_VERSAO).toBe(2);
    });

    it('rejeita chave de cifra que não é 64 hexadecimais e chaves iguais', () => {
      expect(() => validateEnv({ ...base, CPF_CHAVE: 'curta' })).toThrow(
        /CPF_CHAVE/,
      );
      expect(() => validateEnv({ ...base, CPF_HMAC_CHAVE: 'curta' })).toThrow(
        /CPF_HMAC_CHAVE/,
      );
      expect(() =>
        validateEnv({ ...base, CPF_CHAVE: chave, CPF_HMAC_CHAVE: chave }),
      ).toThrow(/diferentes/);
    });
  });
});
