import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getIngestaoQuerySchema = paginationSchema.extend({
  situacao: z
    .enum(['ENFILEIRADO', 'PROCESSANDO', 'INDEXADO', 'FALHOU'])
    .optional(),
});

export class GetIngestaoQueryDto extends createZodDto(getIngestaoQuerySchema) {}
