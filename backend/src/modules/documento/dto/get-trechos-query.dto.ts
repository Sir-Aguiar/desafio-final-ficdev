import { createZodDto } from 'nestjs-zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getTrechosQuerySchema = paginationSchema;

export class GetTrechosQueryDto extends createZodDto(getTrechosQuerySchema) {}
