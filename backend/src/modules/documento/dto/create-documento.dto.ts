import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { codigosTipo } from '../tipos.js';
import { dataOpcionalSchema } from './datas.js';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

const textoOpcional = z
  .string()
  .trim()
  .optional()
  .transform((valor) => valor || undefined);

const tagsSchema = z
  .string()
  .trim()
  .optional()
  .transform((valor) =>
    valor
      ? [
          ...new Set(
            valor
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        ]
      : [],
  );

export const createDocumentoSchema = z
  .strictObject(
    {
      titulo: z.string('Informe o título.').trim().min(1, 'Informe o título.'),
      tipo: z.enum(codigosTipo, 'Escolha o tipo.'),
      servico: z.uuid('Escolha o serviço.'),
      modelo: z.enum(
        ['text-embedding-3-small', 'text-embedding-3-large'],
        'Escolha o modelo de embedding.',
      ),
      descricao: textoOpcional,
      autor: textoOpcional,
      inicioVigencia: dataOpcionalSchema,
      fimVigencia: dataOpcionalSchema,
      tags: tagsSchema,
    },
    chaveDesconhecida,
  )
  .refine(
    (dados) =>
      !dados.inicioVigencia ||
      !dados.fimVigencia ||
      dados.fimVigencia >= dados.inicioVigencia,
    { message: 'O fim da vigência deve ser igual ou posterior ao início.' },
  );

export class CreateDocumentoDto extends createZodDto(createDocumentoSchema) {}
