import { openAsBlob } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';
import {
  TETO_OPENAI_BYTES,
  TranscricaoOpenAiErro,
  TranscricaoOpenAiService,
} from '../../infra/openai/transcricao.service.js';
import { AnexoService } from '../anexo/anexo.service.js';
import { compativel, tipoReal } from '../anexo/tipo-real.js';
import {
  consultaAdministrativa,
  pareceDenuncia,
  pedidoDeDenuncia,
} from '../ia/protecao-denuncia.js';
import { ConversaService } from './conversa.service.js';

/** Limites do áudio de conversa (decisão do usuário). A duração é conferida pelo backend-python. */
export const TETO_AUDIO_BYTES = 50 * 1024 * 1024;
export const TETO_AUDIO_SEGUNDOS = 300;
/** ogg/opus (WhatsApp), mp3, m4a, webm e wav. */
const EXTENSOES = new Set(['ogg', 'mp3', 'm4a', 'webm', 'wav']);
const MAXIMO_TEXTO = 4000;
const MAXIMO_EM_ANDAMENTO = 4;
/** Whisper base em CPU leva até ~0,5x a duração: 5 min + fila. */
const PRAZO_LOCAL_MS = 280_000;
const PRAZO_SONDA_MS = 20_000;

export type MotivoAudio =
  | 'TIPO'
  | 'LONGO'
  | 'GRANDE'
  | 'OCUPADO'
  | 'TEMPO'
  | 'DISCO'
  | 'FALHOU'
  | 'VAZIO';

export const AVISOS_AUDIO: Record<MotivoAudio, string> = {
  TIPO: 'Não consegui ler esse áudio. Envie em ogg, mp3, m4a, webm ou wav, ou escreva em texto.',
  LONGO: 'O áudio passa de 5 minutos. Envie um mais curto ou escreva em texto.',
  GRANDE: 'O áudio é grande demais. Envie um mais curto ou escreva em texto.',
  OCUPADO:
    'Estou com muitos áudios agora. Tente de novo em alguns minutos ou escreva em texto.',
  TEMPO:
    'O áudio demorou demais para ser lido. Envie um mais curto ou escreva em texto.',
  DISCO: 'Não consegui receber o áudio agora. Escreva em texto.',
  FALHOU: 'Não consegui entender o áudio. Pode repetir ou escrever em texto?',
  VAZIO: 'Não consegui entender o áudio. Pode repetir ou escrever em texto?',
};

export type ResultadoTranscricao =
  | { ok: true; texto: string; mime: string; extensao: string }
  | { ok: false; motivo: MotivoAudio };

type Canal = 'WHATSAPP' | 'WEB';

/** Mostra o que foi entendido, para o cidadão corrigir se o áudio foi mal lido. */
export function comEco(transcricao: string, resposta: string) {
  const trecho = Array.from(transcricao);
  const eco =
    trecho.length > 200 ? trecho.slice(0, 199).join('') + '…' : transcricao;
  return `Entendi seu áudio: “${eco}”\n\n${resposta}`;
}

/** Texto sem nada que se leia (silêncio, ruído, "..."): vale como áudio vazio. */
function limpar(bruto: string) {
  const texto = bruto.replace(/\s+/g, ' ').trim();
  return /[\p{L}\p{N}]{2}/u.test(texto) ? texto.slice(0, MAXIMO_TEXTO) : '';
}

/**
 * Áudio como mensagem. Denúncia ou contexto duvidoso: Whisper local, o áudio fica
 * na infraestrutura e vira evidência. Contexto claramente de outro assunto:
 * OpenAI. O texto segue o mesmo fluxo do texto digitado.
 */
@Injectable()
export class AudioService {
  private readonly logger = new Logger(AudioService.name);
  private emAndamento = 0;

  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(ConversaService) private readonly conversa: ConversaService,
    @Inject(AnexoService) private readonly anexos: AnexoService,
    @Inject(TranscricaoOpenAiService)
    private readonly openai: TranscricaoOpenAiService,
  ) {}

  private python() {
    return {
      url: this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000',
      token: this.env.get('CHATBOT_API_TOKEN'),
    };
  }

  private async chamarPython(
    caminho: string,
    rota: 'duracao' | 'transcrever',
    prazoMs: number,
  ) {
    const { url, token } = this.python();
    if (!token) throw new Error('Sem token.');
    const resposta = await fetch(`${url}/audio/${rota}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/octet-stream',
      },
      body: await openAsBlob(caminho),
      signal: AbortSignal.timeout(prazoMs),
      redirect: 'error',
    });
    const corpo = (await resposta.json().catch(() => null)) as {
      codigo?: string;
      texto?: unknown;
      segundos?: unknown;
    } | null;
    return { ok: resposta.ok, corpo };
  }

  private motivoDoPython(codigo: string | undefined): MotivoAudio {
    switch (codigo) {
      case 'LONGO':
        return 'LONGO';
      case 'GRANDE':
        return 'GRANDE';
      case 'OCUPADO':
        return 'OCUPADO';
      case 'TEMPO_ESGOTADO':
        return 'TEMPO';
      case 'ARQUIVO_INVALIDO':
        return 'TIPO';
      default:
        return 'FALHOU';
    }
  }

  /** Confere o tipo pelo conteúdo, transcreve e devolve o texto. Não apaga o arquivo. */
  async transcrever(
    temporario: string,
    motor: 'LOCAL' | 'OPENAI',
    canal: Canal,
  ): Promise<ResultadoTranscricao> {
    if (this.emAndamento >= MAXIMO_EM_ANDAMENTO)
      return { ok: false, motivo: 'OCUPADO' };
    this.emAndamento++;
    try {
      const { size } = await stat(temporario);
      const cabecalho = Buffer.alloc(32);
      const arquivo = await open(temporario, 'r');
      try {
        await arquivo.read(cabecalho, 0, 32, 0);
      } finally {
        await arquivo.close();
      }
      const real = tipoReal(cabecalho);
      if (
        !real ||
        size === 0 ||
        !EXTENSOES.has(real.extensao) ||
        !compativel(real, 'AUDIO')
      )
        return { ok: false, motivo: 'TIPO' };
      if (size > TETO_AUDIO_BYTES) return { ok: false, motivo: 'GRANDE' };

      let bruto: string;
      if (motor === 'LOCAL') {
        const { ok, corpo } = await this.chamarPython(
          temporario,
          'transcrever',
          PRAZO_LOCAL_MS,
        );
        if (!ok || typeof corpo?.texto !== 'string')
          return { ok: false, motivo: this.motivoDoPython(corpo?.codigo) };
        bruto = corpo.texto;
      } else {
        if (size > TETO_OPENAI_BYTES) return { ok: false, motivo: 'GRANDE' };
        // A duração é conferida pelo Python (ffprobe local): nada sai ainda.
        const { ok, corpo } = await this.chamarPython(
          temporario,
          'duracao',
          PRAZO_SONDA_MS,
        );
        if (!ok)
          return { ok: false, motivo: this.motivoDoPython(corpo?.codigo) };
        bruto = await this.openai.transcrever(
          temporario,
          real.mime,
          real.extensao,
          canal,
        );
      }
      const texto = limpar(bruto);
      return texto
        ? { ok: true, texto, mime: real.mime, extensao: real.extensao }
        : { ok: false, motivo: 'VAZIO' };
    } catch (erro) {
      // Só o nome do erro: a mensagem pode carregar endereços ou conteúdo.
      this.logger.warn(
        `Áudio não transcrito (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
      if (
        erro instanceof TranscricaoOpenAiErro &&
        erro.motivo === 'TEMPO_ESGOTADO'
      )
        return { ok: false, motivo: 'TEMPO' };
      if (erro instanceof Error && erro.name === 'TimeoutError')
        return { ok: false, motivo: 'TEMPO' };
      return { ok: false, motivo: 'FALHOU' };
    } finally {
      this.emAndamento--;
    }
  }

  /**
   * Trata um áudio já gravado em `temporario` (sempre apagado ou guardado aqui).
   * `responder` roda o fluxo normal com o texto transcrito.
   */
  async atender(entrada: {
    sessaoRef: string;
    origemId: string;
    canal: Canal;
    temporario: string;
    responder: (texto: string) => Promise<string>;
  }): Promise<{ resposta: string; transcricao?: string }> {
    const { sessaoRef, origemId, canal, temporario } = entrada;
    let guardado = false;
    try {
      // Triagem: todo áudio é lido primeiro pelo Whisper local, nada sai da infraestrutura.
      const local = await this.transcrever(temporario, 'LOCAL', canal);
      if (!local.ok)
        return {
          resposta: await this.conversa.avisarAudio(
            sessaoRef,
            AVISOS_AUDIO[local.motivo],
          ),
        };
      const pedido = pedidoDeDenuncia(local.texto);
      // Relato de denúncia (dito em qualquer passo) nunca vai à OpenAI. Um simples
      // pedido de denúncia não tem conteúdo a proteger.
      const relato = pareceDenuncia(local.texto) && !pedido;
      let lido = local;
      // Segundo passo só no passo de dúvida e para pergunta administrativa: a OpenAI transcreve melhor termos e acentos
      // das perguntas sobre serviços. Se falhar, vale o texto local.
      // Só se o texto local parece pergunta sobre serviços (vocabulário administrativo):
      // relato sem palavra-chave de denúncia ("o médico me xingou") fica no texto local.
      if (
        !relato &&
        !pedido &&
        consultaAdministrativa(local.texto) &&
        (await this.conversa.motorDeAudio(sessaoRef)) === 'OPENAI'
      ) {
        const nuvem = await this.transcrever(temporario, 'OPENAI', canal);
        if (nuvem.ok) lido = nuvem;
      }
      const inicio = Date.now();
      const antes = await this.conversa.situacaoParaAnexo(sessaoRef);
      const resposta = await entrada.responder(lido.texto);
      const depois = await this.conversa.situacaoParaAnexo(sessaoRef);
      // Denúncia: o áudio é evidência. Só o texto local chega aqui (a OpenAI não ouviu
      // relato). O pedido curto de denúncia não é evidência.
      if (
        lido === local &&
        (antes === 'denuncia' || (depois === 'denuncia' && !pedido))
      ) {
        try {
          const feito = await this.anexos.guardar(
            temporario,
            { sessaoRef, origemId, categoria: 'AUDIO' },
            lido.texto,
          );
          guardado = feito.ok;
          if (feito.ok) await this.conversa.conciliarAnexo(sessaoRef, inicio);
        } catch (erro) {
          this.logger.warn(
            `Áudio de denúncia não guardado (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
          );
        }
      }
      return { resposta, transcricao: lido.texto };
    } finally {
      if (!guardado) await this.anexos.descartarTemporario(temporario);
    }
  }
}
