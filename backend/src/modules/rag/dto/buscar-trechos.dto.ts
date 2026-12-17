import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const limiteInvalido = 'Informe um limite entre 1 e 8.';

export const buscarTrechosSchema = z.strictObject(
  {
    pergunta: z
      .string('Informe a pergunta.')
      .trim()
      .min(1, 'Informe a pergunta.')
      .max(1000, 'A pergunta deve ter no máximo 1000 caracteres.'),
    servicoCodigo: z
      .string('Informe o código do serviço.')
      .trim()
      .min(1, 'Informe o código do serviço.')
      .max(32, 'Informe o código do serviço.'),
    canal: z.enum(['WHATSAPP', 'WEB']).optional(),
    contexto: z
      .string('Informe o contexto como texto.')
      .trim()
      .max(1000, 'O contexto deve ter no máximo 1000 caracteres.')
      .optional(),
    limite: z.coerce
      .number(limiteInvalido)
      .int(limiteInvalido)
      .min(1, limiteInvalido)
      .max(8, limiteInvalido)
      .default(4),
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
  },
);

export class BuscarTrechosDto extends createZodDto(buscarTrechosSchema) {}
