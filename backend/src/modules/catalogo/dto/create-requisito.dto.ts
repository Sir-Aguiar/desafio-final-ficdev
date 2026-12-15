import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

export const createRequisitoSchema = z.strictObject(
  {
    codigo: z
      .string('Informe o código do requisito.')
      .trim()
      .min(1, 'Informe o código do requisito.'),
    nome: z
      .string('Informe o nome do requisito.')
      .trim()
      .min(1, 'Informe o nome do requisito.'),
    obrigatorio: z
      .boolean('Informe se o requisito é obrigatório.')
      .optional()
      .default(true),
  },
  chaveDesconhecida,
);

export class CreateRequisitoDto extends createZodDto(createRequisitoSchema) {}
