import { z } from 'zod';

export const envSchema = z.object({
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: 'Informe uma DATABASE_URL PostgreSQL válida.',
  }),
  PGPASSWORD: z.string().min(1).optional(),
  PORT: z
    .string()
    .trim()
    .regex(/^\d+$/, 'Informe uma porta HTTP válida.')
    .pipe(z.coerce.number<string>().int().min(0).max(65535))
    .default(3000),
  REDIS_URL: z.string('Informe REDIS_URL.').min(1, 'Informe REDIS_URL.'),
  REDIS_PASSWORD: z.string().min(1, 'Informe REDIS_PASSWORD.').optional(),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(source: NodeJS.ProcessEnv): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const issues = result.error.issues
    .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
    .join('; ');
  throw new Error(issues);
}
