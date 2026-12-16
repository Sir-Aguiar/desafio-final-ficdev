import { z } from 'zod';
import { createZodDto } from '../../../common/http/zod-validation.pipe.js';
import { loginSchema } from './login.dto.js';

export const recuperarSenhaSchema = z.object({
  email: loginSchema.shape.email,
});
export class RecuperarSenhaDto extends createZodDto(recuperarSenhaSchema) {}
