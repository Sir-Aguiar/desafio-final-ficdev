import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { mascararCpf } from '../../modules/ia/mascarar.js';

import {
  UsoOpenAiService,
  type CanalDeUso,
} from '../../modules/ia/uso-openai.service.js';
import { tokensValidos } from './tokens-openai.js';

const MODELO = 'text-embedding-3-small';
const PRECO_ENTRADA_USD_POR_MILHAO = 0.02;
const DIMENSAO = 1536;
const TIMEOUT_MS = 15_000;
const MENSAGEM = 'Não foi possível consultar o acervo.';

@Injectable()
export class EmbeddingService {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(UsoOpenAiService) private readonly uso: UsoOpenAiService,
  ) {}

  async vetorizar(
    texto: string,
    contexto: {
      canal: CanalDeUso;
      workflow: 'WF-02' | 'BUSCAR_TRECHOS';
      sinal?: AbortSignal;
    },
  ): Promise<number[]> {
    const chave = this.env.get('OPENAI_API_KEY');
    if (!chave || contexto.sinal?.aborted)
      throw new ApplicationError(503, MENSAGEM);

    const base = this.env.get('OPENAI_BASE_URL').replace(/\/$/, '');
    const inicio = Date.now();
    let tokensEntrada = 0;
    let codigoErro: string | undefined;
    const controle = new AbortController();
    const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
    const sinal = contexto.sinal
      ? AbortSignal.any([contexto.sinal, controle.signal])
      : controle.signal;
    try {
      const resposta = await fetch(`${base}/embeddings`, {
        method: 'POST',
        signal: sinal,
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
        },
        // Última barreira: CPF nunca segue à OpenAI, mesmo se um chamador esquecer de mascarar.
        body: JSON.stringify({ model: MODELO, input: mascararCpf(texto) }),
      });
      if (!resposta.ok) {
        codigoErro = `HTTP_${resposta.status}`;
        throw new ApplicationError(503, MENSAGEM);
      }
      codigoErro = 'RESPOSTA_INVALIDA';
      const corpo = (await resposta.json()) as {
        usage?: { prompt_tokens?: unknown };
      } | null;
      tokensEntrada = tokensValidos(corpo?.usage?.prompt_tokens);
      const vetor = validarEmbedding(corpo);
      codigoErro = undefined;
      return vetor;
    } catch {
      codigoErro = sinal.aborted ? 'TEMPO_ESGOTADO' : (codigoErro ?? 'REDE');
      throw new ApplicationError(503, MENSAGEM);
    } finally {
      clearTimeout(timer);
      await this.uso.registrar({
        canal: contexto.canal,
        workflow: contexto.workflow,
        etapa: 'vetorizar-pergunta',
        modelo: MODELO,
        tokensEntrada,
        tokensSaida: 0,
        custoEstimadoUsd:
          (tokensEntrada * PRECO_ENTRADA_USD_POR_MILHAO) / 1_000_000,
        duracaoMs: Date.now() - inicio,
        sucesso: !codigoErro,
        codigoErro,
        versaoPrompt: 'embedding-v1',
      });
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
