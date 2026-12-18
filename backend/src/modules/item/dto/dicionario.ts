import { z } from 'zod';

const texto = z.string().trim().min(1);
const numero = z.number().int().positive();
const campo = z
  .strictObject({
    valor: texto,
    origem: texto,
    confianca: z.number().min(0).max(1).optional(),
  })
  .nullable();

export const motivosIncompletos = [
  'a',
  'b',
  'c',
  'd',
  'e',
  'f',
  'g',
  'h',
] as const;
export const esferas = ['ESTADUAL', 'NACIONAL', 'NAO_INFORMADA'] as const;

/**
 * Pré-veredito sugerido pela IA (ou pelo motor local). Opcional: dicionários
 * anteriores à Parte 9 continuam válidos. `sugestao` só é nula na falha da IA
 * (motivo `e`); o gestor decide manualmente nesse caso.
 */
export const preVereditoSchema = z.strictObject({
  sugestao: z.enum(['VIAVEL', 'NAO_VIAVEL']).nullable(),
  analise: z.string().trim().min(1).max(4000),
  informacoes_incompletas: z.boolean(),
  motivos_incompletos: z.array(z.enum(motivosIncompletos)).max(8),
  fontes: z
    .array(
      z.strictObject({
        documento_id: texto,
        titulo: texto,
        esfera: z.enum(esferas),
      }),
    )
    .max(8),
  origem: z.enum(['LOCAL', 'OPENAI']),
  gerado_em: z.iso.datetime(),
});
export type PreVeredito = z.infer<typeof preVereditoSchema>;

// Contrato persistido. Mudanças incompatíveis devem usar outra versão.
export const dicionarioV1 = z
  .strictObject({
    versao_esquema: z.literal(1),
    gerado_em: z.iso.datetime(),
    protocolo: texto,
    categoria: z.enum(['orientacoes', 'solicitacoes', 'manifestacoes']),
    servico_codigo: z.string().regex(/^SES(0[1-9]|10)$/),
    dados_extraidos: z.record(texto, campo),
    verificacoes: z.array(
      z.strictObject({
        codigo: texto,
        resultado: z.enum(['ok', 'alerta', 'pendente', 'nao_aplicavel']),
        detalhe: texto,
      }),
    ),
    fontes: z.array(
      z.strictObject({
        documento_id: texto,
        titulo: texto,
        versao: texto,
        trecho_ref: texto,
      }),
    ),
    pendencias: z.array(
      z.strictObject({
        tipo: z.enum([
          'DOCUMENTO_AUSENTE',
          'DOCUMENTO_ILEGIVEL',
          'DOCUMENTO_INVALIDO',
          'DADO_AUSENTE',
          'DADO_INCONSISTENTE',
        ]),
        requisito_ou_campo: texto,
        situacao: z.enum(['aberta', 'resolvida']),
      }),
    ),
    resultado_proposto: z
      .strictObject({
        triagem: z.enum(['VIAVEL', 'NAO_VIAVEL']),
        motivo: texto.nullable(),
      })
      .nullable(),
    minuta_resposta: texto.nullable(),
    pre_veredito: preVereditoSchema.nullable().optional(),
    versao: numero,
    situacao: z.enum([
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
    revisao: z
      .strictObject({
        decisao: z.enum(['APROVADA', 'REPROVADA', 'CORRECAO_SOLICITADA']),
        responsavel: z.uuid(),
        data: z.iso.datetime(),
        versao_aprovada: numero.nullable(),
        justificativa: texto.nullable(),
      })
      .nullable(),
  })
  .refine((d) => {
    const r = d.revisao;
    if (d.resultado_proposto && d.categoria !== 'solicitacoes') return false;
    if (d.situacao === 'APROVADO' || d.situacao === 'RESPONDIDO')
      return (
        r?.decisao === 'APROVADA' &&
        r.versao_aprovada === d.versao &&
        !!d.minuta_resposta &&
        (d.categoria !== 'solicitacoes' || !!d.resultado_proposto) &&
        (d.resultado_proposto?.triagem !== 'NAO_VIAVEL' || !!r.justificativa)
      );
    if (d.situacao === 'EM_CORRECAO')
      return (
        !!r &&
        r.decisao !== 'APROVADA' &&
        !!r.justificativa &&
        r.versao_aprovada === null
      );
    return r === null;
  }, 'Revisão incompatível com a situação ou a versão da resposta.');

export const dicionarioSchema = z.discriminatedUnion('versao_esquema', [
  dicionarioV1,
]);
export type Dicionario = z.infer<typeof dicionarioSchema>;
