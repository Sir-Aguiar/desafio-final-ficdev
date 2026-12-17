import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
// O PostgreSQL recusa o caractere nulo.
const semNulo = (maximo: number) =>
  z
    .string()
    .max(maximo)
    .refine((v) => !v.includes('\u0000'), 'Caractere inválido.');

export class PedirComplementoDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    orientacao: semNulo(400).pipe(
      z.string().trim().min(5, 'Descreva o que precisa ser complementado.'),
    ),
  }),
) {}
export class BuscarFontesDto extends createZodDto(
  z.strictObject({
    busca: semNulo(120).default(''),
  }),
) {}

const edicao = z.strictObject({
  versao: z.number().int().positive(),
  // Cabe em uma mensagem do WhatsApp junto do cabeçalho.
  texto: semNulo(3000),
  trechos: z
    .array(z.string().regex(/^[a-f0-9-]{36}:[a-f0-9]{64}$/))
    .max(5)
    .optional(),
});

export class TextoDto extends createZodDto(edicao) {}
export class DecisaoDto extends createZodDto(
  edicao.extend({
    decisao: z.enum(['APROVADA', 'CORRECAO_SOLICITADA', 'REPROVADA']),
    justificativa: semNulo(500).optional(),
    resultadoTriagem: z.enum(['VIAVEL', 'NAO_VIAVEL']).optional(),
  }),
) {}
