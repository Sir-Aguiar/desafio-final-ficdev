import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { extensoesArquivo, limiteArquivo } from './limites.js';

@Injectable()
export class ArquivoService {
  constructor(private readonly env: EnvService) {}

  async gravar(conteudo: Buffer, nomeOriginal: string) {
    const extensao = extname(nomeOriginal).toLowerCase();
    if (!extensoesArquivo.some((item) => item === extensao)) {
      throw new ApplicationError(
        400,
        'Escolha um PDF, CSV, XLSX, TXT ou Markdown.',
      );
    }
    if (conteudo.length === 0) {
      throw new ApplicationError(400, 'Escolha um arquivo com conteúdo.');
    }
    if (conteudo.length > limiteArquivo) {
      throw new ApplicationError(400, 'Escolha um arquivo de até 25 MB.');
    }

    const chave = `${randomUUID()}${extensao}`;
    const diretorio = this.env.get('ACERVO_DIR');
    await mkdir(diretorio, { recursive: true });
    await writeFile(this.caminho(chave), conteudo);
    return { chave, tamanho: conteudo.length };
  }

  async abrir(chave: string) {
    const caminho = this.caminho(chave);
    try {
      await stat(caminho);
    } catch (erro) {
      if (ausente(erro)) {
        throw new ApplicationError(404, 'Arquivo não encontrado.');
      }
      throw erro;
    }
    return createReadStream(caminho);
  }

  async remover(chave: string) {
    await rm(this.caminho(chave), { force: true });
  }

  private caminho(chave: string) {
    if (!chave || chave.includes('\0')) {
      throw new ApplicationError(404, 'Arquivo não encontrado.');
    }
    const diretorio = resolve(this.env.get('ACERVO_DIR'));
    const caminho = resolve(diretorio, chave);
    if (caminho !== diretorio && !caminho.startsWith(diretorio + sep)) {
      throw new ApplicationError(404, 'Arquivo não encontrado.');
    }
    if (caminho === diretorio) {
      throw new ApplicationError(404, 'Arquivo não encontrado.');
    }
    return caminho;
  }
}

function ausente(erro: unknown) {
  return (
    typeof erro === 'object' &&
    erro !== null &&
    'code' in erro &&
    erro.code === 'ENOENT'
  );
}
