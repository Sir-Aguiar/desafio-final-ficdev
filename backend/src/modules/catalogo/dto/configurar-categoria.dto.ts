import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { Acao, CodigoCategoria } from '../../../generated/prisma/client.js';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

export const categoriaParamsSchema = z.object({
  id: z.uuid('Serviço inválido.'),
  codigo: z.enum(CodigoCategoria, 'Informe uma categoria válida.'),
});

export class CategoriaParamsDto extends createZodDto(categoriaParamsSchema) {}

export const configurarCategoriaSchema = z.strictObject(
  {
    ativo: z.boolean('Informe se o vínculo está ativo.'),
    acoes: z.array(z.enum(Acao, 'Informe uma ação válida.')),
  },
  chaveDesconhecida,
);

export class ConfigurarCategoriaDto extends createZodDto(
  configurarCategoriaSchema,
) {}
