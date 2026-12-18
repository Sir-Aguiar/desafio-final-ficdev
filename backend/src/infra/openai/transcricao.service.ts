import { openAsBlob } from 'node:fs';
import { Inject, Injectable } from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';
import {
  UsoOpenAiService,
  type CanalDeUso,
} from '../../modules/ia/uso-openai.service.js';
import { tokensValidos } from './tokens-openai.js';

/** Limite do endpoint de transcrição da OpenAI. */
export const TETO_OPENAI_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 60_000;

export type FalhaTranscricao = 'INDISPONIVEL' | 'TEMPO_ESGOTADO' | 'FALHOU';

/** Falha curta e sem conteúdo: o áudio e o texto nunca entram na mensagem. */
export class TranscricaoOpenAiErro extends Error {
  constructor(readonly motivo: FalhaTranscricao) {
    super(motivo);
  }
}

/**
 * Transcreve áudio de conversa FORA de denúncia. Em denúncia (ou na dúvida) a
 * transcrição é local e este serviço nunca é chamado. Registra só metadados.
 */
@Injectable()
export class TranscricaoOpenAiService {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(UsoOpenAiService) private readonly uso: UsoOpenAiService,
  ) {}

  async transcrever(
    caminho: string,
    mime: string,
    extensao: string,
    canal: CanalDeUso,
  ): Promise<string> {
    const chave = this.env.get('OPENAI_API_KEY');
    if (!chave) throw new TranscricaoOpenAiErro('INDISPONIVEL');
    const modelo = this.env.get('OPENAI_TRANSCRICAO_MODELO');
    const base = this.env.get('OPENAI_BASE_URL').replace(/\/$/, '');
    const inicio = Date.now();
    let tokensEntrada = 0;
    let tokensSaida = 0;
    let codigoErro: string | undefined = 'REDE';
    const sinal = AbortSignal.timeout(TIMEOUT_MS);
    try {
      const formulario = new FormData();
      formulario.set('model', modelo);
      formulario.set('language', 'pt');
      formulario.set('response_format', 'json');
      formulario.set(
        'file',
        new File(
          [await openAsBlob(caminho, { type: mime })],
          `audio.${extensao}`,
          {
            type: mime,
          },
        ),
      );
      const resposta = await fetch(`${base}/audio/transcriptions`, {
        method: 'POST',
        signal: sinal,
        redirect: 'error',
        headers: { Authorization: `Bearer ${chave}` },
        body: formulario,
      });
      if (!resposta.ok) {
        codigoErro = `HTTP_${resposta.status}`;
        throw new TranscricaoOpenAiErro('FALHOU');
      }
      codigoErro = 'RESPOSTA_INVALIDA';
      const corpo = (await resposta.json()) as {
        text?: unknown;
        usage?: { input_tokens?: unknown; output_tokens?: unknown };
      } | null;
      tokensEntrada = tokensValidos(corpo?.usage?.input_tokens);
      tokensSaida = tokensValidos(corpo?.usage?.output_tokens);
      if (typeof corpo?.text !== 'string')
        throw new TranscricaoOpenAiErro('FALHOU');
      codigoErro = undefined;
      return corpo.text;
    } catch (erro) {
      if (sinal.aborted) {
        codigoErro = 'TEMPO_ESGOTADO';
        throw new TranscricaoOpenAiErro('TEMPO_ESGOTADO');
      }
      throw erro instanceof TranscricaoOpenAiErro
        ? erro
        : new TranscricaoOpenAiErro('FALHOU');
    } finally {
      await this.uso.registrar({
        canal,
        workflow: 'CHAT_AUDIO',
        etapa: 'transcrever-audio',
        modelo,
        tokensEntrada,
        tokensSaida,
        custoEstimadoUsd:
          (tokensEntrada * this.env.get('OPENAI_TRANSCRICAO_PRECO_ENTRADA') +
            tokensSaida * this.env.get('OPENAI_TRANSCRICAO_PRECO_SAIDA')) /
          1_000_000,
        duracaoMs: Date.now() - inicio,
        sucesso: !codigoErro,
        codigoErro,
        versaoPrompt: 'transcricao-v1',
      });
    }
  }
}
