export type TipoAnexo = 'IMAGEM' | 'AUDIO' | 'VIDEO';
export type TipoReal = { mime: string; extensao: string; tipos: TipoAnexo[] };

const inicia = (bytes: Buffer, assinatura: number[], deslocamento = 0) =>
  assinatura.every((valor, i) => bytes[deslocamento + i] === valor);
const texto = (bytes: Buffer, de: number, ate: number) =>
  bytes.subarray(de, ate).toString('latin1');

/**
 * Tipo pelo conteúdo, nunca pelo nome nem pelo tipo declarado. Devolve os
 * tipos de anexo compatíveis: um MP4 pode ser vídeo ou só áudio.
 */
export function tipoReal(bytes: Buffer): TipoReal | undefined {
  if (inicia(bytes, [0xff, 0xd8, 0xff]))
    return { mime: 'image/jpeg', extensao: 'jpg', tipos: ['IMAGEM'] };
  if (inicia(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    return { mime: 'image/png', extensao: 'png', tipos: ['IMAGEM'] };
  if (texto(bytes, 0, 4) === 'RIFF' && texto(bytes, 8, 12) === 'WEBP')
    return { mime: 'image/webp', extensao: 'webp', tipos: ['IMAGEM'] };
  if (texto(bytes, 0, 4) === 'RIFF' && texto(bytes, 8, 12) === 'WAVE')
    return { mime: 'audio/wav', extensao: 'wav', tipos: ['AUDIO'] };
  if (texto(bytes, 0, 4) === 'OggS')
    return { mime: 'audio/ogg', extensao: 'ogg', tipos: ['AUDIO'] };
  if (texto(bytes, 0, 6) === '#!AMR\n')
    return { mime: 'audio/amr', extensao: 'amr', tipos: ['AUDIO'] };
  if (
    texto(bytes, 0, 3) === 'ID3' ||
    (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)
  )
    return { mime: 'audio/mpeg', extensao: 'mp3', tipos: ['AUDIO'] };
  if (inicia(bytes, [0x1a, 0x45, 0xdf, 0xa3]))
    return { mime: 'video/webm', extensao: 'webm', tipos: ['VIDEO', 'AUDIO'] };
  if (texto(bytes, 4, 8) === 'ftyp') {
    const marca = texto(bytes, 8, 12);
    if (marca === 'M4A ')
      return { mime: 'audio/mp4', extensao: 'm4a', tipos: ['AUDIO'] };
    if (marca.startsWith('3gp'))
      return { mime: 'video/3gpp', extensao: '3gp', tipos: ['VIDEO', 'AUDIO'] };
    return { mime: 'video/mp4', extensao: 'mp4', tipos: ['VIDEO', 'AUDIO'] };
  }
  return undefined;
}

/** O tipo declarado pela Meta (`image`, `audio`, `video`) precisa bater com o conteúdo. */
export function compativel(real: TipoReal, declarado: TipoAnexo) {
  return real.tipos.includes(declarado);
}
