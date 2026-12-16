import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

export const updateRequisitoSchema = z
  .strictObject(
    {
      nome: z
        .string('Informe o nome do requisito.')
        .trim()
        .min(1, 'Informe o nome do requisito.')
        .optional(),
      obrigatorio: z
        .boolean('Informe se o requisito é obrigatório.')
        .optional(),
      ativo: z.boolean('Informe se o requisito está ativo.').optional(),
    },
    chaveDesconhecida,
  )
  .refine(
    (dados) =>
      dados.nome !== undefined ||
      dados.obrigatorio !== undefined ||
      dados.ativo !== undefined,
    { message: 'Informe o nome, a obrigatoriedade ou a situação.' },
  );

export class UpdateRequisitoDto extends createZodDto(updateRequisitoSchema) {}
