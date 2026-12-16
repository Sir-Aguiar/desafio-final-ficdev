import { z } from 'zod';

export const paginationSchema = z.object({
  page: z.coerce
    .number('Informe a página.')
    .int('Informe uma página inteira.')
    .min(1, 'A página começa em 1.')
    .default(1),
  limit: z.coerce
    .number('Informe o limite.')
    .int('Informe um limite inteiro.')
    .min(1, 'O limite mínimo é 1.')
    .max(100, 'O limite máximo é 100.')
    .default(10),
});

export type PaginationQuery = z.infer<typeof paginationSchema>;

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export function paginate<T>(
  data: T[],
  total: number,
  query: Pick<PaginationQuery, 'page' | 'limit'>,
): PaginatedResult<T> {
  return {
    data,
    total,
    page: query.page,
    limit: query.limit,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}
