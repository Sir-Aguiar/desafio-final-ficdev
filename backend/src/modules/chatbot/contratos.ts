import { z } from 'zod';
import { cpfValido } from '../titular/cpf.js';

const texto = z.string().trim().min(1).max(3000);
const codigo = z.string().regex(/^SES(?:0[1-9]|10)$/);
const data = z.iso.date();
const instante = z.iso.datetime({ offset: true });
const hash = z.string().regex(/^[a-f0-9]{64}$/i);
const id = z.uuid();
/** CPF só com dígitos e verificadores certos. Nunca vai em `relato` nem em texto livre. */
const cpfDigitos = z
  .string()
  .regex(/^\d{11}$/)
  .refine(cpfValido, 'CPF inválido.');
/**
 * CPF do titular nos fluxos identificados (F-102). Duas formas, no máximo uma:
 * `cpf` (campo próprio, o backend cifra e devolve só a máscara) ou `titular_ref`
 * (titular já gravado pelo backend na conversa; é o que o n8n e a `api_outbox` carregam).
 */
const titularDoCidadao = {
  cpf: cpfDigitos.optional(),
  titular_ref: z.uuid().optional(),
};
const modalidade = z.enum(['IDENTIFICADA', 'SIGILOSA', 'ANONIMA']);

export const envelopeAtendimento = z
  .strictObject({
    atendimento_id: id,
    sessao_hash: z.union([id, hash]),
    canal: z.enum(['WHATSAPP', 'WEB', 'HOMOLOGACAO']),
    timestamp_inicio: instante,
    timestamp_fim: instante,
    classificacao: z.strictObject({
      macrofluxo: z.enum(['ORIENTACAO', 'SOLICITACAO', 'MANIFESTACAO']),
      servico_codigo: z.union([codigo, z.literal('OUTROS')]),
      servico_nome: texto,
      confianca_ia: z.number().min(0).max(1).nullable(),
      reclassificado_na_sessao: z.boolean(),
    }),
    cidadao: z
      .strictObject({
        identificado: z.boolean(),
        sigiloso: z.boolean(),
        anonimo: z.literal(false),
        cpf: cpfDigitos.optional(),
        cns: z
          .string()
          .regex(/^\d{15}$/)
          .optional(),
        municipio_residencia: texto.optional(),
        telefone_contato: z
          .string()
          .regex(/^\+?\d{8,15}$/)
          .optional(),
      })
      .nullable(),
    resumo_atendimento: z.strictObject({
      motivo_contato: texto,
      resumo_interacao: texto,
      documentos_citados_rag: z
        .array(
          z.union([
            texto,
            z.strictObject({
              titulo: texto,
              url: z.url({ protocol: /^https$/ }),
            }),
          ]),
        )
        .max(20),
      desfecho: z.string().regex(/^[A-Z][A-Z0-9_]{0,79}$/),
      requer_revisao_humana: z.boolean(),
      protocolo_gerado: texto.nullable(),
    }),
  })
  .refine(
    (e) => Date.parse(e.timestamp_fim) >= Date.parse(e.timestamp_inicio),
    {
      path: ['timestamp_fim'],
      message: 'O fim deve ser igual ou posterior ao início.',
    },
  );

const arquivo = z.strictObject({
  storage_key: texto,
  mime_type: texto,
  tamanho_bytes: z.int().positive(),
  sha256: hash,
});
const confirmacao = z.strictObject({
  aceite_minuta: z.literal(true),
  timestamp_aceite: instante,
  ciencia_lgpd_registrada: z.literal(true),
});
const minutaBase = {
  atendimento_id: id,
  servico_codigo: z.literal('SES01'),
  tipo_solicitacao: z.enum(['CEAF_SOLICITACAO_INICIAL', 'CEAF_RENOVACAO']),
  confirmacao_cidadao: confirmacao,
  ...titularDoCidadao,
};
export const minutaSolicitacao = z.union([
  z.strictObject({
    ...minutaBase,
    origem_territorial: texto,
    paciente: z.strictObject({
      nome_completo: texto,
      nome_mae: texto,
      cpf: cpfDigitos.optional(),
      cns: z.string().regex(/^\d{15}$/),
      raca_cor: texto,
      peso_kg: z.number().positive(),
      altura_cm: z.number().positive(),
      municipio: texto,
      telefone: z.string().regex(/^\+?\d{8,15}$/),
      email: z.email(),
      menor_ou_incapaz: z.boolean(),
      representante: z.record(z.string(), z.unknown()).nullable(),
    }),
    dados_clinicos_lme: z.strictObject({
      cid10: texto,
      diagnostico_texto: texto,
      medicamentos_solicitados: z
        .array(
          z.strictObject({
            nome_dcb: texto,
            quantidade_mensal: texto,
            controle_especial_344: z.boolean(),
          }),
        )
        .min(1)
        .max(6),
      data_emissao_lme: data,
      data_emissao_receita: data,
      cnes_estabelecimento: texto,
      cns_medico: texto,
      crm_medico: texto,
    }),
    conferencia_documental_ses03: z.strictObject({
      status_preliminar: texto,
      lme_dentro_90_dias: z.boolean(),
      limite_6_medicamentos_ok: z.boolean(),
      assinatura_carimbo_detectados: z.boolean(),
      alertas_para_avaliador: z.array(texto).max(20),
    }),
    anexos: z
      .array(arquivo.extend({ tipo_documento: texto, legibilidade_ia: texto }))
      .max(20),
    encaminhamento_administrativo: z.strictObject({
      fila_destino: texto,
      status_protocolo: texto,
    }),
  }),
  z.strictObject({
    ...minutaBase,
    cadastro_ref: id,
    documentos_ref: z.array(id).min(1).max(20),
    alertas: z.array(z.string().regex(/^[A-Z_]{1,80}$/)).max(20),
  }),
]);

const tipologia = z.enum([
  'DENUNCIA',
  'RECLAMACAO',
  'SUGESTAO',
  'ELOGIO',
  'SOLICITACAO',
  'INFORMACAO',
  'SIMPLIFICACAO',
]);
const manifestacaoBase = {
  atendimento_id: id,
  servico_codigo: z.literal('SES09'),
  tipologia,
  modalidade_identificacao: modalidade,
  ...titularDoCidadao,
};
export const manifestacao = z
  .union([
    z.strictObject({
      ...manifestacaoBase,
      identificacao_restrita_ouvidoria: z
        .strictObject({
          nome: texto,
          cpf: cpfDigitos.optional(),
          email: z.email(),
          telefone: z.string().regex(/^\+?\d{8,15}$/),
          consentimento_compartilhamento_identidade: z.boolean(),
        })
        .nullable(),
      fato_denunciado: z.strictObject({
        assunto_categoria: texto,
        relato_detalhado: texto,
        presenciou_fato: z.boolean(),
        data_ocorrido: data,
        horario_aproximado: z.iso.time(),
        frequencia: texto,
        local: z.strictObject({
          uf: z.literal('MT'),
          municipio: texto,
          unidade_saude: texto,
          ponto_referencia: texto,
        }),
        envolvidos: z
          .array(
            z.strictObject({ nome_ou_apelido: texto, cargo_ou_funcao: texto }),
          )
          .max(20),
      }),
      evidencias_multimidia: z
        .array(
          arquivo.extend({
            tipo: texto,
            exif_removido_copia_apuracao: z.boolean(),
            legenda_cidadao: texto,
          }),
        )
        .max(20),
      governanca_ouvidoria: z.strictObject({
        elementos_minimos_verossimilhanca_ok: z.literal(true),
        requer_pseudonimizacao_antes_tramite: z.boolean(),
        prazo_legal_dias: z.int().positive(),
        gerar_protocolo_acompanhamento: z.boolean(),
      }),
    }),
    z.strictObject({
      ...manifestacaoBase,
      relato_ref: id,
      identidade_cofre_ref: id.optional(),
      evidencias_ref: z.array(id).max(20),
      aceite_registrado_em: instante,
    }),
  ])
  .superRefine((m, ctx) => {
    const anonima = m.modalidade_identificacao === 'ANONIMA';
    const identidade =
      'relato_ref' in m
        ? m.identidade_cofre_ref
        : m.identificacao_restrita_ouvidoria;
    if (anonima && !['DENUNCIA', 'RECLAMACAO'].includes(m.tipologia)) {
      ctx.addIssue({
        code: 'custom',
        path: ['tipologia'],
        message: 'Tipologia incompatível com anonimato.',
      });
    }
    if (
      m.tipologia === 'SOLICITACAO' &&
      m.modalidade_identificacao === 'SIGILOSA'
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['modalidade_identificacao'],
        message: 'Solicitações exigem identificação.',
      });
    }
    if (anonima === Boolean(identidade)) {
      ctx.addIssue({
        code: 'custom',
        path: ['modalidade_identificacao'],
        message: 'Identidade incompatível com a modalidade.',
      });
    }
    if (
      'governanca_ouvidoria' in m &&
      anonima &&
      m.governanca_ouvidoria.gerar_protocolo_acompanhamento
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['governanca_ouvidoria'],
        message: 'Manifestação anônima não recebe protocolo.',
      });
    }
  });

export const chaveIdempotencia = id;

/** CPF informado em qualquer ponto do corpo (campo próprio ou dentro de paciente/identificação). */
export function cpfDoCorpo(dados: {
  cpf?: string;
  paciente?: { cpf?: string };
  identificacao_restrita_ouvidoria?: { cpf?: string } | null;
  cidadao?: { cpf?: string } | null;
}): string | undefined {
  return (
    dados.cpf ??
    dados.paciente?.cpf ??
    dados.identificacao_restrita_ouvidoria?.cpf ??
    dados.cidadao?.cpf
  );
}
