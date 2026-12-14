import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const createServicoSchema = z.strictObject(
  {
    codigo: z
      .string('Informe o código do serviço.')
      .trim()
      .min(1, 'Informe o código do serviço.'),
    nome: z
      .string('Informe o nome do serviço.')
      .trim()
      .min(3, 'O nome deve ter ao menos 3 caracteres.'),
    descricao: z
      .string('Informe a descrição do serviço.')
      .trim()
      .min(1, 'Informe a descrição do serviço.'),
  },
  {
    error: (issue) =>
      issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
  },
);

export class CreateServicoDto extends createZodDto(createServicoSchema) {}

export type ServicoInput = z.infer<typeof createServicoSchema>;
