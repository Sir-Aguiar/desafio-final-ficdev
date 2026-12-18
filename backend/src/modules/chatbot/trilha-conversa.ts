import { createHash } from 'node:crypto';
import type { Conversa } from './conversa.js';
import { VERSAO_FLUXO } from '../trilha/catalogo-nos.js';
import type {
  Canal,
  Desfecho,
  Fluxo,
  Macroetapa,
  PassoEntrada,
} from '../trilha/trilha.tipos.js';

/** Macroetapa de cada passo da conversa (o mesmo mapa do catálogo de nós). */
export const MACROETAPA_DO_PASSO: Record<Conversa['passo'], Macroetapa> = {
  livre: 'ROTEAMENTO',
  menu: 'ROTEAMENTO',
  assunto: 'ROTEAMENTO',
  confirmar: 'ROTEAMENTO',
  escolher: 'ROTEAMENTO',
  duvida: 'CONSULTA_ACERVO',
  mais: 'RESPOSTA',
  cenario: 'COLETA_DADOS',
  ciencia: 'ENTRADA_CONSENTIMENTO',
  cpf: 'COLETA_DADOS',
  tipo: 'COLETA_DADOS',
  municipio: 'COLETA_DADOS',
  medicamento: 'COLETA_DADOS',
  texto: 'COLETA_DADOS',
  nome: 'COLETA_DADOS',
  telefone: 'COLETA_DADOS',
  encaminhamento: 'COLETA_DADOS',
  resumo: 'COLETA_DADOS',
  protocolo: 'CONSULTA_ACERVO',
  consulta_cpf: 'CONSULTA_ACERVO',
  complemento_cpf: 'CONSULTA_ACERVO',
  complemento_anexo: 'CONSULTA_ACERVO',
};

export const fluxoDaConversa = (
  conversa: Conversa | null,
): Fluxo | undefined =>
  conversa?.fluxo === 'solicitacao'
    ? 'SOLICITACAO'
    : conversa?.fluxo === 'manifestacao'
      ? 'MANIFESTACAO'
      : undefined;

type Parcial = Pick<PassoEntrada, 'no' | 'macroetapa'> &
  Partial<
    Omit<
      PassoEntrada,
      | 'chave'
      | 'atendimentoRef'
      | 'canal'
      | 'origem'
      | 'versaoFluxo'
      | 'no'
      | 'macroetapa'
    >
  >;

/**
 * Passos de um turno da conversa. Ficam guardados até o fim do turno: se o
 * atendimento for denúncia, nada é enviado e só a marca SIGILO é gravada.
 * Só códigos, ids e números: nunca o texto do cidadão ou do bot.
 */
export class Turno {
  readonly passos: PassoEntrada[] = [];
  sigilo: boolean;

  constructor(
    readonly ref: string,
    readonly canal: Canal,
    private readonly mensagemId: string,
    sigilo = false,
  ) {
    this.sigilo = sigilo;
  }

  add(passo: Parcial) {
    if (this.sigilo) return;
    this.passos.push({
      motor: 'REGRA',
      resultado: 'CONCLUIDA',
      ...passo,
      chave: `be.${createHash('sha256')
        .update(`${this.ref}:${this.mensagemId}`)
        .digest('hex')
        .slice(0, 32)}.${this.passos.length}`,
      atendimentoRef: this.ref,
      canal: this.canal,
      origem: 'BACKEND',
      versaoFluxo: VERSAO_FLUXO,
    });
  }
}

export type DesfechoDoTurno = Desfecho | undefined;
