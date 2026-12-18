/** Aviso de resposta publicada pelo WhatsApp: regras puras, sem rede nem banco. */

/** Janela de atendimento gratuito da Meta, contada da última mensagem do cidadão. */
export const JANELA_MS = 24 * 60 * 60 * 1000;
export const MAX_TENTATIVAS = 3;
/** Espera antes de repetir um envio que falhou: cresce com o número de tentativas. */
export const ESPERA_BASE_MS = 2 * 60 * 1000;
/** Só avisa versões publicadas há pouco: evita reenviar histórico ao ligar o recurso. */
export const IDADE_MAXIMA_MS = 7 * 24 * 60 * 60 * 1000;
/** A chave vive mais que a janela para distinguir "fora da janela" de "outro canal". */
export const GUARDA_JANELA_SEGUNDOS = 30 * 24 * 60 * 60;

export const chaveDaJanela = (sessaoRef: string) =>
  `chatbot:wa:janela:${sessaoRef}`;

export type UltimoContato = { de: string; em: number };

export function lerContato(valor: string | null): UltimoContato | null {
  if (!valor) return null;
  try {
    const { de, em } = JSON.parse(valor) as Partial<UltimoContato>;
    return typeof de === 'string' && de && typeof em === 'number'
      ? { de, em }
      : null;
  } catch {
    return null;
  }
}

export const janelaAberta = (contato: UltimoContato, agora: number) =>
  agora - contato.em < JANELA_MS;

/** Só aviso e protocolo: a situação e a resposta ficam na consulta por protocolo. */
export const mensagemDeEntrega = (protocolo: string, manifestacao = false) =>
  `Há uma atualização na sua ${manifestacao ? 'manifestação' : 'solicitação'}, protocolo ${protocolo}. Para ver, envie uma mensagem aqui, escolha "Consultar um protocolo" e informe o número do protocolo.`;

export const podeTentarDeNovo = (
  entrega: { tentativas: number; atualizadaEm: Date },
  agora: number,
) =>
  entrega.tentativas === 0 ||
  agora - entrega.atualizadaEm.getTime() >= ESPERA_BASE_MS * entrega.tentativas;
