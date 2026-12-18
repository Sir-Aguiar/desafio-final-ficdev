import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import {
  CANAIS,
  DESFECHOS,
  FLUXOS,
  passoSchema,
  type EstadoAtendimento,
} from '../trilha.tipos.js';

/** Corpo estrito do `POST /v1/trilha/passos`. */
export class PassoDto extends createZodDto(passoSchema) {}

const estados = ['COM_TRILHA', 'SEM_TRILHA', 'SIGILO'] as const satisfies
  readonly EstadoAtendimento[];

/** Filtros da lista (F-89). Até 50 itens por página. */
export class ListaReplayDto extends createZodDto(
  z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(50),
    inicio: z.iso.date().optional(),
    fim: z.iso.date().optional(),
    canal: z.enum(CANAIS).optional(),
    fluxo: z.enum(FLUXOS).optional(),
    desfecho: z.enum(DESFECHOS).optional(),
    estado: z.enum(estados).optional(),
    comFalha: z
      .enum(['true', 'false'])
      .transform((v) => v === 'true')
      .optional(),
    protocolo: z
      .string()
      .regex(/^MT-[0-9A-Z]{1,40}$/i, 'Informe o protocolo.')
      .transform((v) => v.toUpperCase())
      .optional(),
  }),
) {}

/** Trecho de passos do detalhe (F-90): a partir da sequência `de`, até `limite`. */
export class DetalheReplayDto extends createZodDto(
  z.object({
    de: z.coerce.number().int().min(1).default(1),
    limite: z.coerce.number().int().min(1).max(500).default(500),
  }),
) {}

export class CatalogoReplayDto extends createZodDto(
  z.object({ versao: z.string().regex(/^[A-Za-z0-9._-]{1,30}$/).optional() }),
) {}
