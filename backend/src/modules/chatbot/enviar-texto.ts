export function enviarTexto(
  canal: { versao: string; phoneId: string; token: string },
  destino: string,
  mensagem: string,
) {
  return fetch(
    `https://graph.facebook.com/${canal.versao}/${canal.phoneId}/messages`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${canal.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: destino,
        type: 'text',
        text: { preview_url: false, body: mensagem },
      }),
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    },
  );
}
