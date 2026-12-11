import { z } from 'zod';

export const envSchema = z.object({
  REDIS_URL: z.string('Informe REDIS_URL.').min(1, 'Informe REDIS_URL.'),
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
