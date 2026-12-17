import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
import { paginationSchema } from '../../../common/pagination/pagination.types.js';
export class GetItensDto extends createZodDto(
  paginationSchema.extend({
    fluxo: z.enum(['solicitacao', 'manifestacao']).optional(),
    cenario: z.string().max(80).optional(),
    tipo: z.string().max(80).optional(),
    situacao: z.string().max(80).optional(),
    municipio: z.string().max(80).optional(),
    protocolo: z.string().max(80).optional(),
    inicio: z.iso.date().optional(),
    fim: z.iso.date().optional(),
  }),
) {}
export class ClassificacaoDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    classificacao: z.enum([
      'Reclamação',
      'Sugestão',
      'Elogio',
      'Solicitação de providências',
      'Denúncia',
    ]),
    orgaoSugerido: z.string().trim().min(1).max(100).optional(),
    justificativa: z.string().trim().min(1).max(500),
  }),
) {}
export class EncaminhamentoDto extends createZodDto(
  z.strictObject({
    versao: z.number().int().positive(),
    destino: z.string().trim().min(1).max(100),
    justificativa: z.string().trim().min(1).max(500),
  }),
) {}
