import type {
  Canal,
  CodigoCategoria,
  Prisma,
} from '../../../generated/prisma/client.js';

/** Atendimento de orientação lido pelas views do painel (`analitico`). */
export type OrientacaoRegistrada = { canal: Canal };

export type RecebimentoChatbot = {
  id: string;
  tipo: string;
  atendimentoId: string;
  resumo: Prisma.JsonValue;
};

export type EventoEntrega = 'PUBLICADA' | 'REPROVADA';

export type EntregaPendente = {
  processoId: string;
  versao: number;
  evento: EventoEntrega;
  /** Manifestação muda só o texto do aviso. */
  manifestacao: boolean;
  /** Denúncia ou manifestação sigilosa: nunca recebe aviso. */
  sigiloso: boolean;
  protocolo: string;
  sessaoRef: string;
  entrega: { id: string; tentativas: number; atualizadaEm: Date } | null;
};

export type EstadoFinalEntrega =
  'ENVIADA' | 'FORA_DA_JANELA' | 'SEM_CANAL' | 'FALHOU';

export abstract class ChatbotRepository {
  abstract buscarRecebimento(id: string): Promise<RecebimentoChatbot | null>;
  abstract buscarVinculo(
    servico: string,
    categoria: CodigoCategoria,
  ): Promise<{ id: string } | null>;
  abstract inserirSeAusente(dados: {
    id: string;
    atendimentoId: string;
    tipo: string;
    servicoCategoriaId?: string;
    resumo: Prisma.InputJsonObject;
    /** Só na primeira gravação do recebimento: reentrega não duplica. */
    orientacao?: OrientacaoRegistrada;
  }): Promise<RecebimentoChatbot>;
  /** Versões publicadas desde `desde` sem aviso concluído (sem registro ou PENDENTE). */
  abstract listarEntregasPendentes(
    desde: Date,
    limite: number,
  ): Promise<EntregaPendente[]>;
  /** Cria o registro da versão se não existir. Idempotente por processo, versão e evento. */
  abstract reservarEntrega(
    processoId: string,
    versao: number,
    evento: EventoEntrega,
  ): Promise<{
    id: string;
    estado: string;
    tentativas: number;
    atualizadaEm: Date;
  }>;
  /** Conta uma tentativa. `false` se outra instância já a tomou. */
  abstract iniciarTentativa(
    id: string,
    tentativasAnteriores: number,
  ): Promise<boolean>;
  abstract falharTentativa(id: string, codigoErro: string): Promise<void>;
  abstract concluirEntrega(
    id: string,
    estado: EstadoFinalEntrega,
    codigoErro?: string,
  ): Promise<void>;
}
