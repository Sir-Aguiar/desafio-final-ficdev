import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { codigosTipo } from '../tipos.js';
import { dataAtualizavelSchema } from './datas.js';

const chaveDesconhecida = {
  error: (issue: { code: string }) =>
    issue.code === 'unrecognized_keys' ? 'Campo não reconhecido.' : undefined,
};

const textoAtualizavel = z
  .union([z.string().trim(), z.null()])
  .optional()
  .transform((valor) => {
    if (typeof valor !== 'string') return valor;
    const texto = valor.trim();
    return texto ? texto : null;
  });

const tagsAtualizaveis = z
  .string()
  .trim()
  .optional()
  .transform((valor) =>
    valor === undefined
      ? undefined
      : [
          ...new Set(
            valor
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean),
          ),
        ],
  );

export const updateDocumentoSchema = z
  .strictObject(
    {
      titulo: z
        .string('Informe o título.')
        .trim()
        .min(1, 'Informe o título.')
        .optional(),
      tipo: z.enum(codigosTipo, 'Escolha o tipo.').optional(),
      servico: z.uuid('Escolha o serviço.').optional(),
      descricao: textoAtualizavel,
      autor: textoAtualizavel,
      inicioVigencia: dataAtualizavelSchema,
      fimVigencia: dataAtualizavelSchema,
      tags: tagsAtualizaveis,
      ativo: z.boolean('Informe se o documento está ativo.').optional(),
    },
    chaveDesconhecida,
  )
  .refine(
    (dados) =>
      dados.titulo !== undefined ||
      dados.tipo !== undefined ||
      dados.servico !== undefined ||
      dados.descricao !== undefined ||
      dados.autor !== undefined ||
      dados.inicioVigencia !== undefined ||
      dados.fimVigencia !== undefined ||
      dados.tags !== undefined ||
      dados.ativo !== undefined,
    { message: 'Informe ao menos um campo para atualizar.' },
  )
  .refine(
    (dados) =>
      !dados.inicioVigencia ||
      !dados.fimVigencia ||
      dados.fimVigencia >= dados.inicioVigencia,
    { message: 'O fim da vigência deve ser igual ou posterior ao início.' },
  );

export class UpdateDocumentoDto extends createZodDto(updateDocumentoSchema) {}
