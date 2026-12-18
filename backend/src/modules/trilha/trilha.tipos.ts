/**
 * Contrato da trilha do atendimento (replay no painel do gestor).
 * Só códigos, ids e números: nenhum campo carrega texto do cidadão ou do bot.
 */
import { z } from 'zod';

export const CANAIS = ['WEB', 'WHATSAPP'] as const;
export const ORIGENS = [
  'BACKEND',
  'WF-01',
  'WF-02',
  'WF-03',
  'WF-04',
  'WF-05',
  'WF-06',
] as const;
export const MACROETAPAS = [
  'ENTRADA_CONSENTIMENTO',
  'ROTEAMENTO',
  'COLETA_DADOS',
  'CONSULTA_ACERVO',
  'RESPOSTA',
  'REGISTRO_PROTOCOLO',
  'REVISAO_HUMANA',
] as const;
export const MOTORES = ['REGRA', 'LOCAL', 'OPENAI'] as const;
export const RESULTADOS = [
  'CONCLUIDA',
  'FALHOU',
  'NOVA_TENTATIVA',
  'ENCAMINHADA',
  'BLOQUEADA',
  'CONTINGENCIA',
] as const;
export const FLUXOS = [
  'DUVIDA',
  'SOLICITACAO',
  'MANIFESTACAO',
  'CONSULTA',
  'MENU',
] as const;
export const DESFECHOS = [
  'REGISTRADO',
  'CONSULTADO',
  'ORIENTADO',
  'CANCELADO',
  'EXPIRADO',
  'ABANDONADO',
  'URGENCIA',
  'INDISPONIVEL',
] as const;
/** Valores de `Conversa.passo` (em minúsculas, como no código). */
export const PASSOS_CONVERSA = [
  'livre',
  'menu',
  'assunto',
  'confirmar',
  'escolher',
  'duvida',
  'mais',
  'cenario',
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
] as const;

export type Canal = (typeof CANAIS)[number];
export type Origem = (typeof ORIGENS)[number];
export type Macroetapa = (typeof MACROETAPAS)[number];
export type Motor = (typeof MOTORES)[number];
export type Resultado = (typeof RESULTADOS)[number];
export type Fluxo = (typeof FLUXOS)[number];
export type Desfecho = (typeof DESFECHOS)[number];

/** Código em maiúsculas: sem espaço, então não cabe texto livre. */
export const codigo = z
  .string()
  .regex(/^[A-Z][A-Z0-9_.:-]{0,99}$/, 'Informe código permitido.');
const ferramenta = z
  .string()
  .regex(/^[A-Za-z][A-Za-z0-9_.:-]{0,99}$/, 'Informe código permitido.');
const chave = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{7,99}$/, 'Informe chave permitida.');

/** Esquema estrito do passo. Campo fora dele é recusado com 400. */
export const passoSchema = z
  .strictObject({
    /** Idempotência: o mesmo passo reenviado com a mesma chave não cria outra linha. */
    chave,
    atendimentoRef: z.uuid(),
    /** Opcional. Sem ela (ou se já usada), o backend assume a próxima da trilha. */
    sequencia: z.number().int().positive().max(100000).optional(),
    duracaoMs: z.number().int().nonnegative().max(86_400_000).default(0),
    canal: z.enum(CANAIS),
    origem: z.enum(ORIGENS),
    /** Código estável do nó (catálogo), nunca o rótulo. */
    no: codigo,
    macroetapa: z.enum(MACROETAPAS),
    passoAntes: z.enum(PASSOS_CONVERSA).optional(),
    passoDepois: z.enum(PASSOS_CONVERSA).optional(),
    decisao: codigo.optional(),
    ferramenta: ferramenta.optional(),
    motor: z.enum(MOTORES),
    resultado: z.enum(RESULTADOS),
    tentativa: z
      .strictObject({
        atual: z.number().int().positive().max(100),
        maximo: z.number().int().positive().max(100),
      })
      .refine((v) => v.atual <= v.maximo, 'Tentativa inválida.')
      .optional(),
    codigoErro: codigo.optional(),
    fontes: z
      .array(z.strictObject({ documentoId: z.uuid(), versao: codigo }))
      .max(20)
      .default([]),
    /** Ex.: evento "anexo recebido" com tipo e estado (nunca o arquivo). */
    referencias: z
      .array(
        z.strictObject({
          tipo: codigo,
          estado: codigo.optional(),
          id: z.uuid().optional(),
        }),
      )
      .max(20)
      .default([]),
    versaoFluxo: z.string().regex(/^[A-Za-z0-9._-]{1,30}$/),
    fluxo: z.enum(FLUXOS).optional(),
    desfecho: z.enum(DESFECHOS).optional(),
    processoId: z.uuid().optional(),
    /** Protocolo gerado no registro; o servidor o liga ao processo. Não é dado pessoal. */
    protocolo: z
      .string()
      .regex(/^MT-[0-9A-Z]{1,40}$/)
      .optional(),
    /** Só no passo que chamou a OpenAI (números, sem prompt nem resposta). */
    modelo: z
      .string()
      .regex(/^[A-Za-z0-9][A-Za-z0-9._:-]{0,59}$/)
      .optional(),
    tokensEntrada: z.number().int().nonnegative().max(10_000_000).optional(),
    tokensSaida: z.number().int().nonnegative().max(10_000_000).optional(),
    custoUsd: z.number().nonnegative().max(100_000).optional(),
    /** O atendimento virou denúncia: marca SIGILO e não grava este passo. */
    sigilo: z.boolean().optional(),
  })
  .refine(
    (p) =>
      (p.modelo === undefined &&
        p.tokensEntrada === undefined &&
        p.tokensSaida === undefined &&
        p.custoUsd === undefined) ||
      (p.motor === 'OPENAI' &&
        p.modelo !== undefined &&
        p.tokensEntrada !== undefined &&
        p.tokensSaida !== undefined &&
        p.custoUsd !== undefined),
    'Modelo, tokens e custo só no passo da OpenAI, e juntos.',
  );

export type PassoEntrada = z.input<typeof passoSchema>;
export type PassoValido = z.output<typeof passoSchema>;

/** Resposta da gravação. Sempre 200 quando o corpo é válido (reenvio incluso). */
export type GravacaoResposta = {
  status: 'GRAVADO' | 'DUPLICADO' | 'SIGILO' | 'DESLIGADA';
};

export type EstadoAtendimento = 'COM_TRILHA' | 'SEM_TRILHA' | 'SIGILO';

/** Item da lista. SIGILO e SEM_TRILHA trazem só o que está declarado aqui. */
export type ItemLista =
  | {
      estado: 'COM_TRILHA';
      atendimentoRef: string;
      refCurta: string;
      canal: Canal;
      fluxo: Fluxo | null;
      desfecho: Desfecho | null;
      iniciadoEm: string;
      passos: number;
      falhas: number;
      protocolo: string | null;
    }
  | {
      estado: 'SEM_TRILHA';
      atendimentoRef: string;
      refCurta: string;
      canal: Canal | null;
      iniciadoEm: string;
      protocolo: string | null;
    }
  | {
      estado: 'SIGILO';
      atendimentoRef: string;
      refCurta: string;
      canal: Canal | null;
      iniciadoEm: string;
    };

export type ListaResposta = {
  itens: ItemLista[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type StatusMacroetapa =
  'CONCLUIDA' | 'COM_FALHA' | 'EM_ANDAMENTO' | 'NAO_PERCORRIDA';

export type PassoSaida = {
  tipo: 'PASSO';
  sequencia: number;
  ocorridoEm: string;
  no: string;
  /** `true` quando o nó não existe na versão do fluxo gravada. */
  noRemovido: boolean;
  macroetapa: Macroetapa;
  origem: Origem;
  passoAntes: string | null;
  passoDepois: string | null;
  decisao: string | null;
  ferramenta: string | null;
  motor: Motor;
  resultado: Resultado;
  duracaoMs: number;
  tentativa: { atual: number; maximo: number } | null;
  codigoErro: string | null;
  fontes: { documentoId: string; titulo: string | null; versao: string }[];
  referencias: { tipo: string; estado: string | null }[];
  versaoFluxo: string;
  tokens: {
    modelo: string;
    entrada: number;
    saida: number;
    custoUsd: number;
  } | null;
};

export type PassoAusente = { tipo: 'NAO_REGISTRADO'; sequencia: number };

export type ResumoMacroetapa = {
  macroetapa: Macroetapa;
  status: StatusMacroetapa;
  passos: number;
  duracaoMs: number;
  falhas: number;
  novasTentativas: number;
};

export type DetalheComTrilha = {
  estado: 'COM_TRILHA';
  atendimentoRef: string;
  canal: Canal;
  fluxo: Fluxo | null;
  desfecho: Desfecho | 'EM_ANDAMENTO';
  iniciadoEm: string;
  ultimoEm: string;
  versaoFluxo: string;
  protocolo: string | null;
  processoId: string | null;
  passos: (PassoSaida | PassoAusente)[];
  /** Há mais passos além deste trecho: peça `de=` o próximo valor. */
  proximo: number | null;
  resumo: {
    macroetapas: ResumoMacroetapa[];
    /** Eventos de auditoria do protocolo (EventoAuditoria), sem duplicar os passos. */
    auditoria: {
      eventos: number;
      falhas: number;
      revisaoHumana: number;
    } | null;
    totais: {
      passos: number;
      duracaoMs: number;
      falhas: number;
      novasTentativas: number;
      tokensEntrada: number;
      tokensSaida: number;
      custoUsd: number;
    };
  };
};

export type DetalheSemTrilha = {
  estado: 'SEM_TRILHA' | 'SIGILO';
  atendimentoRef: string;
  /** Texto fixo para a tela. Nunca vem acompanhado de nós, tempos ou contagem. */
  aviso: string;
};

export type DetalheResposta = DetalheComTrilha | DetalheSemTrilha;

export type NoCatalogo = {
  no: string;
  rotulo: string;
  macroetapa: Macroetapa;
  /** WF-01..WF-06 ou BACKEND. */
  origem: Origem;
  /** Nó exclusivo de um canal só aparece nele. `null` vale para os dois. */
  canal: Canal | null;
  /** Nome do nó no n8n (só para nós de workflow). */
  nomeN8n: string | null;
  /** O nó emite passo na trilha. */
  instrumentado: boolean;
};

export type LigacaoCatalogo = { de: string; para: string };

export type CatalogoResposta = {
  versao: string;
  nos: NoCatalogo[];
  ligacoes: LigacaoCatalogo[];
};

export const AVISO_SIGILO = 'Sem trilha por sigilo.';
export const AVISO_SEM_TRILHA = 'Sem trilha: atendimento anterior ao replay.';
