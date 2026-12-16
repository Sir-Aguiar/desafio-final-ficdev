import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getServicosQuerySchema = paginationSchema.extend({
  search: z
    .string()
    .trim()
    .optional()
    .transform((valor) => valor || undefined),
  ativo: z
    .enum(['true', 'false'], 'Informe ativo como true ou false.')
    .optional()
    .transform((valor) => (valor === undefined ? undefined : valor === 'true')),
  sort: z
    .enum(
      ['codigo', 'nome', 'criadoEm'],
      'Ordene por codigo, nome ou criadoEm.',
    )
    .default('criadoEm'),
  order: z
    .enum(['asc', 'desc'], 'A ordenação deve ser asc ou desc.')
    .default('desc'),
});

export class GetServicosQueryDto extends createZodDto(getServicosQuerySchema) {}

export type ServicosQuery = z.infer<typeof getServicosQuerySchema>;
