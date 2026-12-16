export type CanalDeEnvio = { versao: string; phoneId: string; token: string };

const api = (canal: CanalDeEnvio, recurso: 'messages' | 'media') =>
  `https://graph.facebook.com/${canal.versao}/${canal.phoneId}/${recurso}`;

function enviarMensagem(
  canal: CanalDeEnvio,
  destino: string,
  conteudo: Record<string, unknown>,
) {
  return fetch(api(canal, 'messages'), {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${canal.token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: destino,
      ...conteudo,
    }),
    signal: AbortSignal.timeout(8_000),
    redirect: 'error',
  });
}

export const enviarTexto = (
  canal: CanalDeEnvio,
  destino: string,
  mensagem: string,
) =>
  enviarMensagem(canal, destino, {
    type: 'text',
    text: { preview_url: false, body: mensagem },
  });

/** Sobe o PDF para a Meta e envia a mensagem que o referencia. */
export async function enviarDocumento(
  canal: CanalDeEnvio,
  destino: string,
  arquivo: Blob,
  nome: string,
) {
  const corpo = new FormData();
  corpo.set('messaging_product', 'whatsapp');
  corpo.set('type', 'application/pdf');
  corpo.set('file', new Blob([arquivo], { type: 'application/pdf' }), nome);
  const upload = await fetch(api(canal, 'media'), {
    method: 'POST',
    headers: { Authorization: `Bearer ${canal.token}` },
    body: corpo,
    signal: AbortSignal.timeout(8_000),
    redirect: 'error',
  });
  if (!upload.ok) throw new Error('Upload não confirmado.');
  const { id } = (await upload.json()) as { id?: unknown };
  if (typeof id !== 'string') throw new Error('Upload sem identificador.');
  const envio = await enviarMensagem(canal, destino, {
    type: 'document',
    document: { id, filename: nome },
  });
  if (!envio.ok) throw new Error('Documento não confirmado.');
}
