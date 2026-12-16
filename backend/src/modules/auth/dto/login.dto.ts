import { z } from 'zod';
import { createZodDto } from '../../../common/http/zod-validation.pipe.js';

export const loginSchema = z.object(
  {
    email: z
      .string('Informe o e-mail.')
      .trim()
      .min(1, 'Informe o e-mail.')
      .pipe(z.email('Informe um e-mail válido, como nome@ses.mt.gov.br.')),
    senha: z.string('Informe a senha.').trim().min(1, 'Informe a senha.'),
  },
  { error: 'Informe o e-mail e a senha.' },
);

export class LoginDto extends createZodDto(loginSchema) {}
