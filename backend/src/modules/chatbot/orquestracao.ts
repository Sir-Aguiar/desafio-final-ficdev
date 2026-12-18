import { z } from 'zod';
import { chavesDeCenario } from '../item/item.js';
import type { Conversa } from './conversa.js';

/** Contrato com o workflow de conversa (WF-06). */
const conversa = z.object({
  passo: z.enum([
    'livre',
    'menu',
    'assunto',
    'confirmar',
    'escolher',
    'cenario',
    'duvida',
    'ciencia',
    'cpf',
    'tipo',
    'municipio',
    'medicamento',
    'texto',
    'nome',
    'telefone',
    'encaminhamento',
    'resumo',
    'protocolo',
    'consulta_cpf',
    'complemento_cpf',
    'complemento_anexo',
    'mais',
  ]),
  fluxo: z.enum(['solicitacao', 'manifestacao']).optional(),
  cenario: z.enum(chavesDeCenario).optional(),
  tipo: z.string().max(60).optional(),
  municipio: z.string().max(80).optional(),
  texto: z.string().max(3000).optional(),
  medicamento: z.string().max(120).optional(),
  nome: z.string().max(80).optional(),
  telefone: z
    .string()
    .regex(/^(whatsapp|\d{10,11})$/)
    .optional(),
  recusouNumero: z.boolean().optional(),
  // Consulta: só o protocolo digitado, à espera do CPF (nunca o CPF).
  protocoloConsulta: z.string().max(60).optional(),
  processoComplemento: z.uuid().optional(),
  // CPF: só referência e máscara. O número nunca viaja no estado da conversa.
  titularRef: z.uuid().optional(),
  cpfMascara: z
    .string()
    .regex(/^\*\*\*\.\*\*\*\.\*\*\*-\d{2}$/)
    .optional(),
  cpfStatus: z.enum(['INFORMADO', 'RECUSADO', 'NAO_SE_APLICA']).optional(),
  cpfTentativas: z.number().int().min(0).max(5).optional(),
  // SES04: como terminou a etapa do encaminhamento (só o fato, nunca o conteúdo).
  encaminhamento: z.enum(['anexado', 'pendente']).optional(),
  operacaoId: z.uuid().optional(),
  // Tentativas seguidas sem entender e pedido de resumo curto (menu na terceira ou depois do resumo).
  tentativas: z.number().int().min(0).max(5).optional(),
  resumoPedido: z.boolean().optional(),
});

export const decisaoDoFluxo = z.object({
  resposta: z.string().min(1).max(4096),
  conversa,
  acao: z.literal('duvida').nullish(),
});

export type Decisao = z.infer<typeof decisaoDoFluxo>;

export type Orquestrar = (contexto: {
  conversa: Conversa | null;
  registroDisponivel: boolean;
  /** Atendimento da trilha (replay). Ausente em denúncia ou com a trilha desligada. */
  trilhaRef?: string;
}) => Promise<Decisao>;

/** O que precisa estar guardado para gravar. */
export const dadosDoRegistro = conversa
  .pick({
    fluxo: true,
    tipo: true,
    municipio: true,
    texto: true,
    operacaoId: true,
  })
  .required()
  .extend({
    cenario: z.enum(chavesDeCenario).optional(),
    medicamento: z.string().optional(),
    nome: z.string().optional(),
    telefone: z.string().optional(),
    titularRef: z.uuid().optional(),
    cpfStatus: z.enum(['INFORMADO', 'RECUSADO', 'NAO_SE_APLICA']).optional(),
  })
  // P-26: solicitação sem medicamento, nome ou telefone não é registrada.
  .refine(
    (d) => d.fluxo !== 'solicitacao' || (d.medicamento && d.nome && d.telefone),
  );
