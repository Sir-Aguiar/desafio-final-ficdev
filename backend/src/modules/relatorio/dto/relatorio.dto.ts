import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
export const pacoteSchema = z.strictObject({
  periodo: z.strictObject({ inicio: z.iso.date(), fim: z.iso.date() }),
  filtros: z.strictObject({
    categoria: z
      .enum(['ORIENTACOES', 'SOLICITACOES', 'MANIFESTACOES'])
      .nullable(),
  }),
  versaoDados: z.strictObject({
    extraidoEm: z.iso.datetime({ offset: true }),
    ultimoEventoEm: z.iso.datetime({ offset: true }),
  }),
  indicadores: z
    .array(
      z.strictObject({
        id: z.string().max(40),
        nome: z.string().max(150),
        tipo: z.enum(['fluxo', 'estoque']),
        valor: z.number().finite(),
        unidade: z.string().max(60),
        n: z.number().nonnegative().nullable(),
        denominador: z.string().max(300),
      }),
    )
    .max(100),
  fontes: z
    .array(
      z.strictObject({
        documentoId: z.uuid(),
        versao: z.string().trim().min(1).max(100),
      }),
    )
    .max(30)
    .default([]),
  limitacoes: z.array(z.string().max(1000)).max(30),
});
export class ReceberRelatorioDto extends createZodDto(
  pacoteSchema
    .extend({
      relatorioId: z.uuid().optional(),
      versaoEsperada: z.number().int().positive().optional(),
      texto: z.string().trim().min(1).max(30000),
    })
    .refine((v) => v.periodo.fim >= v.periodo.inicio, 'Periodo invalido.')
    .refine(
      (v) => Boolean(v.relatorioId) === Boolean(v.versaoEsperada),
      'Informe relatorio e versao juntos.',
    ),
) {}
export class TextoRelatorioDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    texto: z.string().trim().min(1).max(30000),
  }),
) {}
export class DecidirRelatorioDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    decisao: z.enum(['APROVADO', 'CORRECAO', 'REPROVADO']),
    justificativa: z.string().trim().max(1000).optional(),
  }),
) {}

export class IntegracaoHeadersDto extends createZodDto(
  z.object({
    'idempotency-key': z.uuid('Informe chave UUID de idempotencia.'),
  }),
) {}
