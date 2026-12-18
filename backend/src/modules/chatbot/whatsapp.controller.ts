import { ConversaService } from './conversa.service.js';
import { temUrgencia } from './conversa.js';
import { ANEXO_RECEBIDO, AVISOS_ANEXO } from './anexo-avisos.js';
import { AnexoService } from '../anexo/anexo.service.js';
import { AudioService, AVISOS_AUDIO, comEco } from './audio.service.js';
import type { TipoAnexo } from '../anexo/tipo-real.js';
import { fluxoN8n } from './fluxo-n8n.js';
import { enviarTexto, type CanalDeEnvio } from './enviar-texto.js';
import { GUARDA_JANELA_SEGUNDOS, chaveDaJanela } from './entrega-whatsapp.js';
import { enviarMinuta } from './minuta.js';
import { WhatsappCanalService } from './whatsapp-canal.service.js';
import {
  BadGatewayException,
  BadRequestException,
  Controller,
  ForbiddenException,
  Get,
  Headers,
  Header,
  HttpCode,
  Inject,
  Logger,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  type RawBodyRequest,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { EnvService } from '../../config/env.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { iguais, uuidOpaco, validarAssinatura } from './biano.js';

const fone = z.string().regex(/^\d{8,15}$/);
const lote = z.object({
  entry: z.array(
    z.object({
      changes: z.array(z.object({ field: z.string(), value: z.unknown() })),
    }),
  ),
});
const midiaMeta = z
  .object({
    id: z.string().min(1).max(200),
    caption: z.string().max(4096).optional(),
  })
  .optional();
const mensagens = z.object({
  metadata: z.object({ phone_number_id: z.string() }),
  messages: z
    .array(
      z.object({
        id: z.string().min(1).max(250),
        from: fone,
        type: z.string(),
        text: z.object({ body: z.string() }).optional(),
        image: midiaMeta,
        audio: midiaMeta,
        voice: midiaMeta,
        video: midiaMeta,
      }),
    )
    .optional(),
});
// M-8: avisa que recebeu antes de a resposta passar de 8 s.
const AVISO_ESPERA_MS = 7_000;
const AVISO_ESPERA = 'Recebi sua mensagem. Já respondo.';

/** PDF e outros arquivos: só vale foto (imagem). */
const AVISO_DOCUMENTO =
  'Só aceito imagem como documento. Não consigo ler PDF nem outros arquivos: envie uma foto do documento.';

const midias = new Set([
  'audio',
  'voice',
  'image',
  'video',
  'document',
  'sticker',
]);

// Áudio não é anexo: vira mensagem (ver `AudioService`).
const categorias: Record<string, TipoAnexo> = {
  image: 'IMAGEM',
  video: 'VIDEO',
};

type MensagemMeta = z.infer<typeof mensagens>['messages'] extends
  (infer M)[] | undefined
  ? M
  : never;

function audioDaMensagem(msg: MensagemMeta) {
  return msg.type === 'audio' || msg.type === 'voice'
    ? (msg.audio ?? msg.voice)
    : undefined;
}

function midiaAnexavel(msg: MensagemMeta) {
  const categoria = categorias[msg.type];
  const dados = msg.image ?? msg.video;
  if (!categoria || !dados) return undefined;
  return { categoria, mediaId: dados.id, legenda: dados.caption };
}

@Public()
@Controller('webhooks/whatsapp')
export class WhatsappController {
  private readonly logger = new Logger(WhatsappController.name);

  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(WhatsappCanalService) private readonly canal: WhatsappCanalService,
    @Inject(ConversaService) private readonly conversa: ConversaService,
    @Inject(AnexoService) private readonly anexos: AnexoService,
    @Inject(AudioService) private readonly audio: AudioService,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  verificar(
    @Query('hub.mode') modo: string,
    @Query('hub.verify_token') token: string,
    @Query('hub.challenge') desafio: string,
  ) {
    const esperado = this.env.get('WA_VERIFY_TOKEN');
    if (
      !esperado ||
      modo !== 'subscribe' ||
      typeof token !== 'string' ||
      typeof desafio !== 'string' ||
      !iguais(esperado, token)
    )
      throw new ForbiddenException();
    return desafio;
  }

  private async enviarPdf(
    sessionId: string,
    canal: CanalDeEnvio,
    destino: string,
  ) {
    try {
      const dados = await this.conversa.retirarMinuta(sessionId);
      const token = this.env.get('CHATBOT_API_TOKEN');
      if (!dados || !token) return;
      const url =
        this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000';
      await enviarMinuta({ url, token }, canal, destino, dados);
    } catch (erro) {
      // Só o nome do erro: a mensagem pode citar o destinatário.
      this.logger.warn(
        `PDF não enviado (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
  }

  private async receberAnexo(
    sessaoRef: string,
    origemId: string,
    midia: NonNullable<ReturnType<typeof midiaAnexavel>>,
    canal: { versao: string; token: string },
  ) {
    const situacao = await this.conversa.situacaoParaAnexo(
      sessaoRef,
      midia.categoria,
    );
    if (situacao !== 'ok') return AVISOS_ANEXO[situacao];
    const inicio = Date.now();
    const resultado = await this.anexos.receberDaMeta({
      sessaoRef,
      origemId,
      categoria: midia.categoria,
      mediaId: midia.mediaId,
      canal,
    });
    if (!resultado.ok) return AVISOS_ANEXO[resultado.motivo];
    return (
      (await this.conversa.conciliarAnexo(sessaoRef, inicio)) ?? ANEXO_RECEBIDO
    );
  }

  /** Áudio do cidadão: baixa, transcreve e responde como se fosse texto. */
  private async receberAudio(
    sessaoRef: string,
    messageId: string,
    mediaId: string,
    destino: string,
    canal: { versao: string; token: string },
    hmlKey: string,
  ) {
    const baixado = await this.anexos.baixarDaMeta(mediaId, canal);
    if (!baixado.ok)
      return this.conversa.avisarAudio(
        sessaoRef,
        baixado.motivo === 'DISCO' ? AVISOS_AUDIO.DISCO : AVISOS_AUDIO.FALHOU,
      );
    const { resposta, transcricao } = await this.audio.atender({
      sessaoRef,
      origemId: messageId,
      canal: 'WHATSAPP',
      temporario: baixado.temporario,
      responder: (texto) => {
        const { duvida, orquestrar } = fluxoN8n({
          canal: 'WHATSAPP',
          hmlKey,
          sessionId: sessaoRef,
          messageId,
          texto,
          urlDuvida: this.env.get('WA_N8N_WEBHOOK_URL'),
        });
        return this.conversa.responder(
          sessaoRef,
          messageId,
          texto,
          duvida,
          orquestrar,
          destino,
        );
      },
    });
    return transcricao && resposta ? comEco(transcricao, resposta) : resposta;
  }

  @Post()
  @HttpCode(200)
  async receber(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-wa-proxy-timestamp') timestamp: string,
    @Headers('x-wa-proxy-signature') assinatura: string,
  ) {
    const segredo = this.env.get('WA_PROXY_SHARED_SECRET');
    const chaveSessao = this.env.get('WA_SESSION_SECRET');
    const hmlKey = this.env.get('WA_N8N_HEADER_KEY');
    const versao = this.env.get('WA_GRAPH_VERSION');
    if (!segredo || !chaveSessao || !hmlKey || !versao) {
      throw new ServiceUnavailableException(
        'O serviço está temporariamente indisponível.',
      );
    }
    if (
      !req.rawBody ||
      !assinatura ||
      !timestamp ||
      !validarAssinatura(req.rawBody, timestamp, assinatura, segredo)
    ) {
      throw new UnauthorizedException();
    }

    const { phoneNumberId: phoneId, token: acesso } =
      await this.canal.credenciais();
    if (!phoneId || !acesso) {
      throw new ServiceUnavailableException(
        'O serviço está temporariamente indisponível.',
      );
    }
    const payload = lote.safeParse(req.body);
    if (!payload.success)
      throw new BadRequestException('Envelope Meta inválido.');
    for (const item of payload.data.entry) {
      for (const evento of item.changes) {
        if (evento.field !== 'messages') continue;
        const parsed = mensagens.safeParse(evento.value);
        if (!parsed.success)
          throw new BadRequestException('Evento de mensagem inválido.');
        if (parsed.data.metadata.phone_number_id !== phoneId) continue;
        for (const msg of parsed.data.messages ?? []) {
          const anexavel = midiaAnexavel(msg);
          const audio = audioDaMensagem(msg);
          // P-09: urgência na legenda vale como mensagem de texto.
          const legendaUrgente =
            anexavel?.legenda && temUrgencia(anexavel.legenda)
              ? anexavel.legenda
              : undefined;
          const texto = msg.type === 'text' ? msg.text?.body : legendaUrgente;
          if (texto === undefined && !midias.has(msg.type)) continue;
          const sessionId = uuidOpaco(
            chaveSessao,
            'sessao',
            `${phoneId}:${msg.from}`,
          );
          // Marca o último contato: a Meta só aceita texto livre por 24 h depois dele.
          await this.redis.client.set(
            chaveDaJanela(sessionId),
            JSON.stringify({ de: msg.from, em: Date.now() }),
            'EX',
            GUARDA_JANELA_SEGUNDOS,
          );
          const messageId = uuidOpaco(
            chaveSessao,
            'mensagem',
            `${phoneId}:${msg.id}`,
          );
          const chave = `chatbot:wa:${messageId}`;
          const redis = this.redis.client;
          if (!(await redis.set(chave, 'processando', 'EX', 45, 'NX'))) {
            if ((await redis.get(chave)) === 'processando')
              throw new ServiceUnavailableException(
                'Mensagem em processamento.',
              );
            continue;
          }

          const { duvida, orquestrar } = fluxoN8n({
            canal: 'WHATSAPP',
            hmlKey,
            sessionId,
            messageId,
            texto,
            urlDuvida: this.env.get('WA_N8N_WEBHOOK_URL'),
          });

          const canal = { versao, phoneId, token: acesso };
          const espera = setTimeout(() => {
            void enviarTexto(canal, msg.from, AVISO_ESPERA).catch(() => {});
          }, AVISO_ESPERA_MS);
          let mensagem: string;
          try {
            mensagem = audio
              ? await this.receberAudio(
                  sessionId,
                  messageId,
                  audio.id,
                  msg.from,
                  { versao, token: acesso },
                  hmlKey,
                )
              : msg.type === 'document' && texto === undefined
                ? await this.conversa.avisarAudio(sessionId, AVISO_DOCUMENTO)
                : anexavel && !legendaUrgente
                  ? await this.receberAnexo(sessionId, messageId, anexavel, {
                      versao,
                      token: acesso,
                    })
                  : await this.conversa.responder(
                      sessionId,
                      messageId,
                      texto ?? null,
                      duvida,
                      orquestrar,
                      msg.from,
                    );
          } catch {
            await redis.del(chave);
            throw new BadGatewayException('Falha no workflow de atendimento.');
          } finally {
            clearTimeout(espera);
          }

          // Após uma tentativa de envio, reentregas automáticas não repetem uma
          // resposta cujo resultado ficou indeterminado por timeout de rede.
          await redis.set(chave, 'envio_iniciado', 'EX', 7 * 24 * 60 * 60);
          // Limite P-15 já avisado: nada a enviar.
          if (!mensagem) continue;
          let enviado: Response;
          try {
            enviado = await enviarTexto(canal, msg.from, mensagem);
          } catch {
            throw new BadGatewayException('Resultado do envio não confirmado.');
          }
          if (!enviado.ok) {
            if (enviado.status === 429 || enviado.status < 500)
              await redis.del(chave);
            throw new BadGatewayException(
              'A API do WhatsApp não confirmou o envio.',
            );
          }
          // O protocolo já foi por texto: o PDF não segura o webhook.
          void this.enviarPdf(sessionId, canal, msg.from);
        }
      }
    }
    return { success: true };
  }
}
