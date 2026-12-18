import { z } from 'zod';

const opcional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(
    (valor) => (valor === '' ? undefined : valor),
    schema.optional(),
  );

const segundosPorUnidade = { s: 1, m: 60, h: 3600, d: 86400 } as const;
const duracaoJwt = z
  .string()
  .trim()
  .transform((valor, ctx) => {
    const partes = /^([1-9]\d*)(s|m|h|d)$/.exec(valor);
    const erro = 'Informe a duração do JWT com unidade s, m, h ou d, como 8h.';
    if (partes) {
      const unidade = partes[2] as keyof typeof segundosPorUnidade;
      const segundos = Number(partes[1]) * segundosPorUnidade[unidade];
      if (Number.isSafeInteger(segundos)) return segundos;
    }
    ctx.addIssue({ code: 'custom', message: erro });
    return z.NEVER;
  });

export const envSchema = z
  .object({
    SMTP_URL: opcional(z.url({ protocol: /^smtps?$/ })),
    MAIL_FROM: opcional(z.email('Informe um remetente de e-mail válido.')),
    APP_PUBLIC_URL: opcional(z.url({ protocol: /^https?$/ })),
    SMTP_REQUIRE_TLS: z
      .enum(['true', 'false'])
      .default('true')
      .transform((valor) => valor === 'true'),
    DATABASE_URL: z.url({
      protocol: /^postgres(ql)?$/,
      error: 'Informe uma DATABASE_URL PostgreSQL válida.',
    }),
    CHATBOT_API_TOKEN: z.union([z.literal(''), z.string().min(32)]).default(''),
    JWT_SECRET: z
      .string('Informe JWT_SECRET.')
      .trim()
      .min(32, 'Use pelo menos 32 caracteres em JWT_SECRET.'),
    JWT_EXPIRES_IN: duracaoJwt,
    WA_VERIFY_TOKEN: opcional(z.string().min(1)),
    WA_PROXY_SHARED_SECRET: opcional(z.string().min(1)),
    WA_SESSION_SECRET: opcional(z.string().min(32)),
    WA_PHONE_NUMBER_ID: opcional(z.string().regex(/^\d{5,30}$/)),
    WA_N8N_HEADER_KEY: opcional(z.string().min(1)),
    WA_META_ACCESS_TOKEN: opcional(z.string().min(1)),
    WA_META_APP_ID: opcional(z.string().regex(/^\d{5,32}$/)),
    WA_META_CONFIG_ID: opcional(z.string().regex(/^\d{5,32}$/)),
    WA_META_APP_SECRET: opcional(z.string().min(1)),
    WA_META_STORAGE_KEY: opcional(z.string().regex(/^[0-9a-fA-F]{64}$/)),
    WA_META_REGISTRATION_PIN: opcional(z.string().regex(/^\d{6}$/)),
    WA_GRAPH_VERSION: opcional(z.string().regex(/^v\d{1,3}\.\d{1,3}$/)),
    WA_N8N_WEBHOOK_URL: opcional(z.url({ protocol: /^https?$/ })),
    PYTHON_API_URL: opcional(z.url({ protocol: /^https?$/ })),
    WA_PUBLIC_WEBHOOK_URL: opcional(z.url({ protocol: /^https$/ })),
    BIANO_ROUTE_ADMIN_URL: opcional(z.url({ protocol: /^https$/ })),
    BIANO_ROUTE_ADMIN_SECRET: opcional(z.string().min(1)),
    PGPASSWORD: z.string().min(1).optional(),
    NODE_ENV: opcional(z.string()),
    // CPF do titular (Parte 11): cifra em repouso e hash de busca, com chaves distintas.
    // Em produção as duas são obrigatórias; fora dela, ausentes, valem chaves fixas de teste.
    CPF_CHAVE: opcional(
      z
        .string()
        .regex(
          /^[0-9a-fA-F]{64}$/,
          'Use 64 caracteres hexadecimais (32 bytes) em CPF_CHAVE.',
        ),
    ),
    CPF_HMAC_CHAVE: opcional(
      z.string().min(32, 'Use pelo menos 32 caracteres em CPF_HMAC_CHAVE.'),
    ),
    CPF_CHAVE_VERSAO: z.preprocess(
      (valor) => (valor === undefined || valor === '' ? '1' : valor),
      z.coerce.number<string>().int().min(1).max(32767),
    ),
    // Replay do atendimento: desliga só a gravação da trilha; o atendimento não muda.
    TRILHA_ATIVA: z
      .enum(['true', 'false'])
      .default('true')
      .transform((valor) => valor === 'true'),
    PORT: z
      .string()
      .trim()
      .regex(/^\d+$/, 'Informe uma porta HTTP válida.')
      .pipe(z.coerce.number<string>().int().min(0).max(65535))
      .default(3000),
    REDIS_URL: z.string('Informe REDIS_URL.').min(1, 'Informe REDIS_URL.'),
    REDIS_PASSWORD: z.string().min(1, 'Informe REDIS_PASSWORD.').optional(),
    ACERVO_DIR: z
      .string()
      .trim()
      .min(1, 'Informe ACERVO_DIR.')
      .default('storage/acervo'),
    ANEXOS_DIR: z
      .string()
      .trim()
      .min(1, 'Informe ANEXOS_DIR.')
      .default('storage/anexos'),
    OPENAI_API_KEY: opcional(z.string().min(1)),
    OPENAI_BASE_URL: z.preprocess(
      (valor) =>
        valor === undefined || valor === ''
          ? 'https://api.openai.com/v1'
          : valor,
      z.url({
        protocol: /^https?$/,
        error: 'Informe uma OPENAI_BASE_URL http(s) válida.',
      }),
    ),
    // Conversa e respostas geradas (F-20, F-22). Preços em USD por 1 milhão de tokens,
    // só para estimar o custo gravado em F-21.
    OPENAI_MODELO: z.preprocess(
      (valor) => (valor === undefined || valor === '' ? 'gpt-4.1-mini' : valor),
      z.string().trim().min(1),
    ),
    OPENAI_PRECO_ENTRADA: preco('0.40'),
    OPENAI_PRECO_SAIDA: preco('1.60'),
    // Transcrição de áudio fora de denúncia (em denúncia a transcrição é local).
    OPENAI_TRANSCRICAO_MODELO: z.preprocess(
      (valor) =>
        valor === undefined || valor === '' ? 'gpt-4o-mini-transcribe' : valor,
      z.string().trim().min(1),
    ),
    OPENAI_TRANSCRICAO_PRECO_ENTRADA: preco('1.25'),
    OPENAI_TRANSCRICAO_PRECO_SAIDA: preco('5.00'),
    RAG_DISTANCIA_MAXIMA: z.preprocess(
      (valor) => (valor === undefined || valor === '' ? '0.6' : valor),
      z
        .string()
        .trim()
        .regex(/^\d+(?:\.\d+)?$/, 'Informe a distância máxima entre 0 e 2.')
        .pipe(
          z.coerce
            .number<string>()
            .min(0, 'Informe a distância máxima entre 0 e 2.')
            .max(2, 'Informe a distância máxima entre 0 e 2.'),
        ),
    ),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production') {
      for (const campo of ['CPF_CHAVE', 'CPF_HMAC_CHAVE'] as const) {
        if (!env[campo])
          ctx.addIssue({
            code: 'custom',
            path: [campo],
            message: `Informe ${campo} em produção (cifra e busca do CPF).`,
          });
      }
    }
    if (
      env.CPF_CHAVE &&
      env.CPF_HMAC_CHAVE &&
      env.CPF_CHAVE.toLowerCase() === env.CPF_HMAC_CHAVE.toLowerCase()
    )
      ctx.addIssue({
        code: 'custom',
        path: ['CPF_HMAC_CHAVE'],
        message: 'CPF_CHAVE e CPF_HMAC_CHAVE devem ser diferentes.',
      });
    const campos = ['SMTP_URL', 'MAIL_FROM', 'APP_PUBLIC_URL'] as const;
    if (campos.some((campo) => env[campo])) {
      for (const campo of campos) {
        if (!env[campo])
          ctx.addIssue({
            code: 'custom',
            path: [campo],
            message:
              'Preencha SMTP_URL, MAIL_FROM e APP_PUBLIC_URL para habilitar a recuperação.',
          });
      }
    }
    if (env.APP_PUBLIC_URL && URL.canParse(env.APP_PUBLIC_URL)) {
      const url = new URL(env.APP_PUBLIC_URL);
      if (
        url.username ||
        url.password ||
        url.search ||
        url.hash ||
        url.pathname !== '/' ||
        (url.protocol !== 'https:' &&
          !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
      ) {
        ctx.addIssue({
          code: 'custom',
          path: ['APP_PUBLIC_URL'],
          message:
            'Use uma origem HTTPS, sem caminho ou credenciais; HTTP é permitido apenas em localhost.',
        });
      }
    }
    if (
      env.SMTP_URL &&
      URL.canParse(env.SMTP_URL) &&
      !env.SMTP_REQUIRE_TLS &&
      !['localhost', '127.0.0.1', '[::1]', 'mailpit'].includes(
        new URL(env.SMTP_URL).hostname,
      )
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['SMTP_REQUIRE_TLS'],
        message: 'Exija TLS para um servidor SMTP externo.',
      });
    }
  });

function preco(padrao: string) {
  return z.preprocess(
    (valor) => (valor === undefined || valor === '' ? padrao : valor),
    z.coerce.number<string>().min(0, 'Informe um preço maior ou igual a zero.'),
  );
}

export type Env = z.infer<typeof envSchema>;

export function validateEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const issues = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(issues);
}
