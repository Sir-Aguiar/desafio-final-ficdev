import { createZodDto } from 'nestjs-zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';

export const getUsersQuerySchema = paginationSchema;
export class GetUsersQueryDto extends createZodDto(getUsersQuerySchema) {}
