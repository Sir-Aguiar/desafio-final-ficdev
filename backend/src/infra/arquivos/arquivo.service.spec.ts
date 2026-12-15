import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { EnvService } from '../../config/env.service.js';
import { ArquivoService } from './arquivo.service.js';

describe('ArquivoService', () => {
  it('grava e abre um arquivo dentro do diretório do acervo', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'acervo-'));
    const service = new ArquivoService(ambiente(diretorio));

    const gravado = await service.gravar(Buffer.from('conteudo'), 'manual.pdf');
    const lido = await readFile(join(diretorio, gravado.chave), 'utf8');
    const stream = await service.abrir(gravado.chave);

    expect(gravado.tamanho).toBe(8);
    expect(lido).toBe('conteudo');
    expect(stream).toBeTruthy();
    stream.destroy();
    await service.remover(gravado.chave);
  });

  it('recusa caminho fora do diretório', async () => {
    const diretorio = await mkdtemp(join(tmpdir(), 'acervo-'));
    const fora = join(tmpdir(), 'segredo.txt');
    await writeFile(fora, 'segredo');
    const service = new ArquivoService(ambiente(diretorio));

    await expect(service.abrir(`../${'segredo.txt'}`)).rejects.toMatchObject({
      status: 404,
      message: 'Arquivo não encontrado.',
    });
  });
});

function ambiente(diretorio: string) {
  return { get: () => diretorio } as unknown as EnvService;
}
