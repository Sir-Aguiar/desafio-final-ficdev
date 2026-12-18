import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { LIMITE_MINUTA } from '../minuta-rica.js';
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
  texto: semNulo(LIMITE_MINUTA),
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

// O limite de 20.000 caracteres vale para o texto sem marcadores e é conferido
// no serviço (422). Aqui só se barra um corpo absurdo.
export class MinutaDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    texto: semNulo(LIMITE_MINUTA * 4),
  }),
) {}
export class RestaurarOriginalDto extends createZodDto(
  z.strictObject({ versao: z.number().int().positive() }),
) {}

export class ConfirmarVereditoDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    veredito: z.enum(['VIAVEL', 'NAO_VIAVEL'], 'Informe Viável ou Não viável.'),
    analise: semNulo(4000).optional(),
    justificativa: semNulo(500).optional(),
    frase: semNulo(100),
  }),
) {}
