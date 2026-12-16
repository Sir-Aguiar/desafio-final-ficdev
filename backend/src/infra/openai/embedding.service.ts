import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';

const MODELO = 'text-embedding-3-small';
const DIMENSAO = 1536;
const TIMEOUT_MS = 15_000;
const MENSAGEM = 'Não foi possível consultar o acervo.';

@Injectable()
export class EmbeddingService {
  constructor(@Inject(EnvService) private readonly env: EnvService) {}

  async vetorizar(texto: string): Promise<number[]> {
    const chave = this.env.get('OPENAI_API_KEY');
    if (!chave) throw new ApplicationError(503, MENSAGEM);

    const base = this.env.get('OPENAI_BASE_URL').replace(/\/$/, '');
    const controle = new AbortController();
    const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
    try {
      const resposta = await fetch(`${base}/embeddings`, {
        method: 'POST',
        signal: controle.signal,
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ model: MODELO, input: texto }),
      });
      if (!resposta.ok) throw new ApplicationError(503, MENSAGEM);
      return validarEmbedding(await resposta.json());
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(503, MENSAGEM, erro);
    } finally {
      clearTimeout(timer);
    }
  }
}

function validarEmbedding(corpo: unknown): number[] {
  const dados =
    corpo && typeof corpo === 'object' && 'data' in corpo ? corpo.data : null;
  const item = Array.isArray(dados) ? dados[0] : null;
  const embedding =
    item && typeof item === 'object' && 'embedding' in item
      ? item.embedding
      : null;
  if (!Array.isArray(dados) || dados.length !== 1) {
    throw new ApplicationError(503, MENSAGEM);
  }
  if (
    !Array.isArray(embedding) ||
    embedding.length !== DIMENSAO ||
    embedding.some(
      (valor) => typeof valor !== 'number' || !Number.isFinite(valor),
    )
  ) {
    throw new ApplicationError(503, MENSAGEM);
  }
  return embedding;
}
