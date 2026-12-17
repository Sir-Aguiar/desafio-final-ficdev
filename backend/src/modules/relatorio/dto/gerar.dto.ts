import { z } from 'zod';
import { createZodDto } from 'nestjs-zod';
const filtro = (valores: string[]) =>
  z
    .array(z.enum(valores))
    .max(valores.length)
    .transform((v) => [...new Set(v)].sort());
export const gerarSchema = z
  .strictObject({
    inicio: z.iso.date(),
    fim: z.iso.date(),
    categorias: filtro(['SOLICITACOES', 'MANIFESTACOES', 'ORIENTACOES']),
    situacoes: filtro([
      'RECEBIDO',
      'EM_TRIAGEM',
      'EM_ANALISE',
      'AGUARDANDO_COMPLEMENTO',
      'ERRO_PROCESSAMENTO',
      'EM_REVISAO',
      'EM_CORRECAO',
      'APROVADO',
      'RESPONDIDO',
      'ENCERRADO',
    ]),
    relatorioId: z.uuid().optional(),
    versaoEsperada: z.number().int().positive().optional(),
  })
  .refine(
    (v) =>
      v.inicio <= v.fim &&
      v.fim <=
        new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Cuiaba' }),
    'Período inválido.',
  )
  .refine(
    (v) => !!v.relatorioId === !!v.versaoEsperada,
    'Informe relatório e versão juntos.',
  );
export class GerarDto extends createZodDto(gerarSchema) {}
