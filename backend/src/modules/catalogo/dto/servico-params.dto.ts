import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const servicoParamsSchema = z.object({
  id: z.uuid('Serviço inválido.'),
});

export class ServicoParamsDto extends createZodDto(servicoParamsSchema) {}
