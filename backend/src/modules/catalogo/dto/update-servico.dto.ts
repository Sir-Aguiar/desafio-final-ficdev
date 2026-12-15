import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

export const updateServicoSchema = z
  .strictObject(
    {
      nome: z
        .string('Informe o nome do serviço.')
        .trim()
        .min(3, 'O nome deve ter ao menos 3 caracteres.')
        .optional(),
      descricao: z
        .string('Informe a descrição do serviço.')
        .trim()
        .min(1, 'Informe a descrição do serviço.')
        .optional(),
      ativo: z.boolean('Informe se o serviço está ativo.').optional(),
    },
    chaveDesconhecida,
  )
  .refine(
    (dados) =>
      dados.nome !== undefined ||
      dados.descricao !== undefined ||
      dados.ativo !== undefined,
    { message: 'Informe o nome, a descrição ou a situação.' },
  );

export class UpdateServicoDto extends createZodDto(updateServicoSchema) {}
