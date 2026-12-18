import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';
import { mascararCpf } from '../../modules/ia/mascarar.js';
import {
  UsoOpenAiService,
  type CanalDeUso,
} from '../../modules/ia/uso-openai.service.js';
import { tokensValidos } from './tokens-openai.js';

const TIMEOUT_MS = 6_000;
const MENSAGEM = 'Não foi possível gerar a resposta.';

type ContextoGeracao = {
  canal: CanalDeUso;
  etapa: 'classificar-servico' | 'responder';
  versaoPrompt: string;
  sinal: AbortSignal;
  json?: boolean;
  validarSaida?: (texto: string) => boolean;
};

/** Gera texto pelo endpoint de chat da OpenAI e registra somente metadados. */
@Injectable()
export class GeracaoService {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(UsoOpenAiService) private readonly uso: UsoOpenAiService,
  ) {}

  get modelo() {
    return this.env.get('OPENAI_MODELO');
  }

  async gerar(
    instrucoes: string,
    entrada: string,
    contexto: ContextoGeracao,
  ): Promise<string> {
    const chave = this.env.get('OPENAI_API_KEY');
    if (!chave || contexto.sinal.aborted)
      throw new ApplicationError(503, MENSAGEM);

    const modelo = this.modelo;
    const base = this.env.get('OPENAI_BASE_URL').replace(/\/$/, '');
    const inicio = Date.now();
    let tokensEntrada = 0;
    let tokensSaida = 0;
    let codigoErro: string | undefined;
    const sinal = AbortSignal.any([
      contexto.sinal,
      AbortSignal.timeout(TIMEOUT_MS),
    ]);

    try {
      const resposta = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: sinal,
        redirect: 'error',
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelo,
          temperature: 0,
          max_completion_tokens: contexto.json ? 900 : 40,
          ...(contexto.json
            ? { response_format: { type: 'json_object' } }
            : {}),
          messages: [
            { role: 'system', content: mascararCpf(instrucoes) },
            { role: 'user', content: mascararCpf(entrada) },
          ],
        }),
      });
      if (!resposta.ok) {
        codigoErro = `HTTP_${resposta.status}`;
        throw new ApplicationError(503, MENSAGEM);
      }
      codigoErro = 'RESPOSTA_INVALIDA';
      const corpo = (await resposta.json()) as {
        choices?: { message?: { content?: unknown } }[];
        usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
      };
      tokensEntrada = tokensValidos(corpo.usage?.prompt_tokens);
      tokensSaida = tokensValidos(corpo.usage?.completion_tokens);
      const texto = corpo.choices?.[0]?.message?.content;
      if (
        typeof texto !== 'string' ||
        !texto.trim() ||
        (contexto.validarSaida && !contexto.validarSaida(texto))
      )
        throw new ApplicationError(503, MENSAGEM);
      codigoErro = undefined;
      return texto.trim();
    } catch {
      codigoErro = sinal.aborted ? 'TEMPO_ESGOTADO' : (codigoErro ?? 'REDE');
      throw new ApplicationError(503, MENSAGEM);
    } finally {
      await this.uso.registrar({
        canal: contexto.canal,
        workflow: 'WF-02',
        etapa: contexto.etapa,
        modelo,
        tokensEntrada,
        tokensSaida,
        custoEstimadoUsd:
          (tokensEntrada * this.env.get('OPENAI_PRECO_ENTRADA') +
            tokensSaida * this.env.get('OPENAI_PRECO_SAIDA')) /
          1_000_000,
        duracaoMs: Date.now() - inicio,
        sucesso: !codigoErro,
        codigoErro,
        versaoPrompt: contexto.versaoPrompt,
      });
    }
  }
}
