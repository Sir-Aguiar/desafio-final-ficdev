import { ConversaService } from './conversa.service.js';
import { LIMITE_TEXTO } from './conversa.js';
import { decisaoDoFluxo, type Orquestrar } from './orquestracao.js';
import { enviarTexto, type CanalDeEnvio } from './enviar-texto.js';
import { enviarComprovante } from './comprovante.js';
import {
  cenarios,
  tiposDeManifestacao,
  tiposDeSolicitacao,
} from '../item/item.js';
import { randomUUID } from 'node:crypto';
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
const mensagens = z.object({
  metadata: z.object({ phone_number_id: z.string() }),
  messages: z
    .array(
      z.object({
        id: z.string().min(1).max(250),
        from: fone,
        type: z.string(),
        text: z.object({ body: z.string() }).optional(),
      }),
    )
    .optional(),
});
const resposta = z.object({
  desfecho: z.string().optional(),
  mensagem: z.string().trim().min(1),
  fontes: z
    .array(z.object({ url: z.url({ protocol: /^https$/ }) }))
    .default([]),
});

// M-8: avisa que recebeu antes de a resposta passar de 8 s.
const AVISO_ESPERA_MS = 7_000;
const AVISO_ESPERA = 'Recebi sua mensagem. Já respondo.';

const midias = new Set(['audio', 'image', 'video', 'document', 'sticker']);

function mensagemWhatsApp(respostaFluxo: z.infer<typeof resposta>) {
  const links = [...new Set(respostaFluxo.fontes.map(({ url }) => url))]
    .filter((url) => url.length <= 500)
    .slice(0, 2);
  const fontes = links.length ? '\n\nFontes\n' + links.join('\n') : '';
  const caracteres = Array.from(respostaFluxo.mensagem);
  const limite = 4096 - Array.from(fontes).length;
  const trecho =
    caracteres.length > limite
      ? caracteres.slice(0, limite - 1).join('') + '…'
      : respostaFluxo.mensagem;
  return trecho + fontes;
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
      const dados = await this.conversa.retirarComprovante(sessionId);
      const token = this.env.get('CHATBOT_API_TOKEN');
      if (!dados || !token) return;
      const url =
        this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000';
      await enviarComprovante({ url, token }, canal, destino, dados);
    } catch (erro) {
      // Só o nome do erro: a mensagem pode citar o destinatário.
      this.logger.warn(
        `PDF não enviado (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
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
        'Canal de homologação ainda não configurado.',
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
        'Canal de homologação ainda não configurado.',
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
          const texto = msg.type === 'text' ? msg.text?.body : undefined;
          if (texto === undefined && !midias.has(msg.type)) continue;
          const sessionId = uuidOpaco(
            chaveSessao,
            'sessao',
            `${phoneId}:${msg.from}`,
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

          const duvida = async () => {
            const url =
              this.env.get('WA_N8N_WEBHOOK_URL') ??
              'http://n8n:5678/webhook/saude-mt-homologacao';
            const wf = await fetch(url, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Saude-Hml-Key': hmlKey,
              },
              body: JSON.stringify({
                session_id: sessionId,
                message_id: messageId,
                canal: 'WHATSAPP',
                texto: texto?.slice(0, 500),
                evento: { tipo: 'ORIENTAR' },
              }),
              signal: AbortSignal.timeout(8_000),
              redirect: 'error',
            });
            if (!wf.ok) throw new Error('Workflow indisponível.');
            const corpo = resposta.parse(await wf.json());
            const mensagem = mensagemWhatsApp(corpo);
            return corpo.desfecho === 'CONFIRMAR_ASSUNTO'
              ? { pergunta: mensagem }
              : mensagem;
          };

          const orquestrar: Orquestrar = async (contexto) => {
            const wf = await fetch('http://n8n:5678/webhook/atendimento-mt', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'X-Saude-Hml-Key': hmlKey,
              },
              body: JSON.stringify({
                sessao: sessionId,
                texto: texto?.slice(0, 4000) ?? null,
                conversa: contexto.conversa,
                novo_id: randomUUID(),
                tipos: {
                  solicitacao: tiposDeSolicitacao,
                  manifestacao: tiposDeManifestacao,
                },
                cenarios,
                limite_texto: LIMITE_TEXTO,
                registro_disponivel: contexto.registroDisponivel,
              }),
              signal: AbortSignal.timeout(8_000),
              redirect: 'error',
            });
            if (!wf.ok) throw new Error('Workflow indisponível.');
            return decisaoDoFluxo.parse(await wf.json());
          };

          const canal = { versao, phoneId, token: acesso };
          const espera = setTimeout(() => {
            void enviarTexto(canal, msg.from, AVISO_ESPERA).catch(() => {});
          }, AVISO_ESPERA_MS);
          let mensagem: string;
          try {
            mensagem = await this.conversa.responder(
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
