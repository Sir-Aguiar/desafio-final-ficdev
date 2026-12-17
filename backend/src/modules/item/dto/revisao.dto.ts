import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
// O PostgreSQL recusa o caractere nulo.
const semNulo = (maximo: number) =>
  z
    .string()
    .max(maximo)
    .refine((v) => !v.includes('\u0000'), 'Caractere inválido.');

const edicao = z.strictObject({
  versao: z.number().int().positive(),
  // Cabe em uma mensagem do WhatsApp junto do cabeçalho.
  texto: semNulo(3000),
});

export class TextoDto extends createZodDto(edicao) {}
export class DecisaoDto extends createZodDto(
  edicao.extend({
    decisao: z.enum(['APROVADA', 'CORRECAO_SOLICITADA', 'REPROVADA']),
    justificativa: semNulo(500).optional(),
    resultadoTriagem: z.enum(['VIAVEL', 'NAO_VIAVEL']).optional(),
  }),
) {}
