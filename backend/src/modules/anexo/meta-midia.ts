import { createWriteStream } from 'node:fs';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export type CanalMidia = { versao: string; token: string };

// A própria Meta limita o que entrega. Este teto só protege contra resposta fora do normal.
const TETO_BYTES = 100 * 1024 * 1024;
const hospedeiros = ['fbsbx.com', 'facebook.com', 'fbcdn.net', 'whatsapp.net'];

export class FalhaDeDownload extends Error {}

const hospedeiroDaMeta = (url: URL) =>
  url.protocol === 'https:' &&
  hospedeiros.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));

/** Baixa a mídia para `destino`. Só o nome do erro sai: a URL tem identificadores. */
export async function baixarMidia(
  canal: CanalMidia,
  mediaId: string,
  destino: string,
  buscar: typeof fetch = fetch,
): Promise<void> {
  const autorizacao = { Authorization: `Bearer ${canal.token}` };
  const meta = await buscar(
    `https://graph.facebook.com/${canal.versao}/${encodeURIComponent(mediaId)}`,
    {
      headers: autorizacao,
      signal: AbortSignal.timeout(8_000),
      redirect: 'error',
    },
  );
  if (!meta.ok) throw new FalhaDeDownload('Mídia indisponível.');
  const { url } = (await meta.json()) as { url?: unknown };
  const endereco = typeof url === 'string' ? new URL(url) : undefined;
  if (!endereco || !hospedeiroDaMeta(endereco))
    throw new FalhaDeDownload('Endereço de mídia inesperado.');

  const arquivo = await buscar(endereco, {
    headers: autorizacao,
    signal: AbortSignal.timeout(60_000),
    redirect: 'error',
  });
  if (!arquivo.ok || !arquivo.body)
    throw new FalhaDeDownload('Mídia indisponível.');
  const declarado = Number(arquivo.headers.get('content-length') ?? 0);
  if (declarado > TETO_BYTES) throw new FalhaDeDownload('Mídia grande demais.');

  let lidos = 0;
  const corpo = Readable.fromWeb(
    arquivo.body as import('node:stream/web').ReadableStream,
  );
  corpo.on('data', (parte: Buffer) => {
    lidos += parte.length;
    if (lidos > TETO_BYTES)
      corpo.destroy(new FalhaDeDownload('Mídia grande demais.'));
  });
  await pipeline(corpo, createWriteStream(destino, { mode: 0o666 }));
}
