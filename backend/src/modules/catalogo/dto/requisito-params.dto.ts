import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const servicoRequisitoParamsSchema = z.object({
  servicoId: z.uuid('Serviço inválido.'),
});

export class ServicoRequisitoParamsDto extends createZodDto(
  servicoRequisitoParamsSchema,
) {}

export const requisitoParamsSchema = servicoRequisitoParamsSchema.extend({
  id: z.uuid('Requisito inválido.'),
});

export class RequisitoParamsDto extends createZodDto(requisitoParamsSchema) {}
