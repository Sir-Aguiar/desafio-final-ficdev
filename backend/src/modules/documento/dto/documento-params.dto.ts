import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const documentoParamsSchema = z.object({
  id: z.uuid('Documento inválido.'),
});

export class DocumentoParamsDto extends createZodDto(documentoParamsSchema) {}
