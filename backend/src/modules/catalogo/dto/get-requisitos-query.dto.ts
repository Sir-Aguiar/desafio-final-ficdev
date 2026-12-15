import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getRequisitosQuerySchema = paginationSchema.extend({
  ativo: z
    .enum(['true', 'false'], 'Informe ativo como true ou false.')
    .optional()
    .transform((valor) => (valor === undefined ? undefined : valor === 'true')),
});

export class GetRequisitosQueryDto extends createZodDto(
  getRequisitosQuerySchema,
) {}
