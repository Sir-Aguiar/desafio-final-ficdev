// Contrato com o worker Python: os dois lados usam estes streams e o mesmo grupo.
export const FILA_INGESTAO = 'ingestao:documentos';
export const FILA_FALHAS = 'ingestao:falhas';
/** Anexos de mídia (OCR e transcrição): consumidos pelo backend-python. */
export const FILA_ANEXOS = 'anexos:processar';
export const GRUPO_INGESTAO = 'workers';

export const CAMPO_DADOS = 'dados';
export const CAMPO_ID_ORIGEM = 'idOrigem';

export type MensagemFila = {
  id: string;
  dados: Record<string, unknown>;
  idOrigem: string | null;
};

export type ConsumidorPendente = {
  nome: string;
  total: number;
};

export type ResumoPendentes = {
  total: number;
  menorId: string | null;
  maiorId: string | null;
  consumidores: ConsumidorPendente[];
};

export type GrupoFila = {
  nome: string;
  consumidores: number;
  pendentes: number;
  ultimaEntrega: string | null;
};
