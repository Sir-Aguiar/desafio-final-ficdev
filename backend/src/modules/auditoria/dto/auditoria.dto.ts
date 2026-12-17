import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';
export const etapas = z.enum([
  'RECEPCAO',
  'EXTRACAO',
  'CLASSIFICACAO',
  'CONSULTA_ACERVO',
  'VERIFICACAO_REGRAS',
  'GERACAO_MINUTA',
  'REVISAO_HUMANA',
  'PUBLICACAO',
  'CALCULO_INDICADORES',
]);
export const resultados = z.enum([
  'CONCLUIDA',
  'FALHOU',
  'NOVA_TENTATIVA',
  'ENCAMINHADA',
  'BLOQUEADA',
]);
export class GetAuditoriaDto extends createZodDto(
  paginationSchema.extend({
    inicio: z.iso.date().optional(),
    fim: z.iso.date().optional(),
    etapa: etapas.optional(),
    resultado: resultados.optional(),
    executor: z.enum(['SISTEMA', 'AGENTE', 'SERVIDOR']).optional(),
    busca: z.string().max(100).optional(),
  }),
) {}
const codigo = z
  .string()
  .regex(/^[A-Z][A-Z0-9_.:-]{0,99}$/, 'Informe codigo permitido.');
export class EventoDto extends createZodDto(
  z.strictObject({
    chave: z.uuid(),
    referenciaId: z.uuid(),
    referenciaTipo: z.enum([
      'SOLICITACAO',
      'MANIFESTACAO',
      'RELATORIO',
      'ATENDIMENTO',
    ]),
    etapa: etapas.exclude(['REVISAO_HUMANA', 'PUBLICACAO']),
    executorTipo: z.enum(['SISTEMA', 'AGENTE']),
    resultado: resultados,
    ferramenta: codigo.optional(),
    duracaoMs: z.number().int().nonnegative().max(86400000),
    codigoErro: codigo.optional(),
    tentativa: z
      .strictObject({
        atual: z.number().int().positive(),
        maximo: z.number().int().positive(),
      })
      .refine((v) => v.atual <= v.maximo, 'Tentativa invalida.')
      .optional(),
    fontes: z
      .array(z.strictObject({ documentoId: z.uuid(), versao: codigo }))
      .max(20)
      .default([]),
    modelo: z
      .strictObject({
        nome: codigo,
        instrucoes: codigo,
        versao: z.number().int().positive(),
      })
      .optional(),
  }),
) {}
