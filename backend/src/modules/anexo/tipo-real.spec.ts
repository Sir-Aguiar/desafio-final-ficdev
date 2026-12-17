import { compativel, tipoReal } from './tipo-real.js';

const com = (...bytes: number[]) =>
  Buffer.concat([Buffer.from(bytes), Buffer.alloc(32)]);

describe('tipo real do anexo', () => {
  it('reconhece imagem pelo conteúdo', () => {
    expect(tipoReal(com(0xff, 0xd8, 0xff, 0xe0))?.mime).toBe('image/jpeg');
    expect(
      tipoReal(com(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))?.mime,
    ).toBe('image/png');
    expect(
      tipoReal(Buffer.from('RIFF\0\0\0\0WEBPVP8 ' + ' '.repeat(20), 'latin1'))
        ?.mime,
    ).toBe('image/webp');
  });

  it('reconhece áudio de nota de voz e vídeo MP4', () => {
    expect(
      tipoReal(Buffer.from('OggS' + '\0'.repeat(30), 'latin1'))?.tipos,
    ).toEqual(['AUDIO']);
    const mp4 = Buffer.from('\0\0\0\x18ftypmp42' + '\0'.repeat(20), 'latin1');
    expect(tipoReal(mp4)).toMatchObject({ mime: 'video/mp4' });
  });

  it('recusa executável e texto, mesmo com nome de imagem', () => {
    expect(
      tipoReal(Buffer.from('MZ' + '\0'.repeat(40), 'latin1')),
    ).toBeUndefined();
    expect(tipoReal(Buffer.from('<html>alert(1)</html>'))).toBeUndefined();
  });

  it('exige que o conteúdo bata com o tipo declarado', () => {
    const png = tipoReal(com(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a))!;
    expect(compativel(png, 'IMAGEM')).toBe(true);
    expect(compativel(png, 'VIDEO')).toBe(false);
  });
});
