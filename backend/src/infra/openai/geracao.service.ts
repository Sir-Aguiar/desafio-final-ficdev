import { Inject, Injectable } from '@nestjs/common';
import { ApplicationError } from '../../common/errors/application-error.js';
import { EnvService } from '../../config/env.service.js';

const MODELO = 'gpt-4.1-mini';
const TIMEOUT_MS = 10_000;
const MENSAGEM = 'Não foi possível gerar a resposta.';

/** Gera texto pelo endpoint de chat da OpenAI. Não decide nada: só redige. */
@Injectable()
export class GeracaoService {
  constructor(@Inject(EnvService) private readonly env: EnvService) {}

  readonly modelo = MODELO;

  async gerar(instrucoes: string, entrada: string): Promise<string> {
    const chave = this.env.get('OPENAI_API_KEY');
    if (!chave) throw new ApplicationError(503, MENSAGEM);

    const base = this.env.get('OPENAI_BASE_URL').replace(/\/$/, '');
    const controle = new AbortController();
    const timer = setTimeout(() => controle.abort(), TIMEOUT_MS);
    try {
      const resposta = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        signal: controle.signal,
        headers: {
          Authorization: `Bearer ${chave}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: this.modelo,
          messages: [
            { role: 'system', content: instrucoes },
            { role: 'user', content: entrada },
          ],
        }),
      });
      if (!resposta.ok) throw new ApplicationError(503, MENSAGEM);
      const corpo = (await resposta.json()) as {
        choices?: { message?: { content?: unknown } }[];
      };
      const texto = corpo.choices?.[0]?.message?.content;
      if (typeof texto !== 'string' || !texto.trim())
        throw new ApplicationError(503, MENSAGEM);
      return texto.trim();
    } catch (erro) {
      if (erro instanceof ApplicationError) throw erro;
      throw new ApplicationError(503, MENSAGEM, erro);
    } finally {
      clearTimeout(timer);
    }
  }
}
