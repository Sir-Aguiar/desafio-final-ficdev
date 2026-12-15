import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getDocumentosQuerySchema = paginationSchema.extend({
  search: z
    .string()
    .trim()
    .optional()
    .transform((valor) => valor || undefined),
  servicoId: z.uuid('Serviço inválido.').optional(),
  ativo: z
    .enum(['true', 'false'], 'Informe ativo como true ou false.')
    .optional()
    .transform((valor) => (valor === undefined ? undefined : valor === 'true')),
});

export class GetDocumentosQueryDto extends createZodDto(
  getDocumentosQuerySchema,
) {}
