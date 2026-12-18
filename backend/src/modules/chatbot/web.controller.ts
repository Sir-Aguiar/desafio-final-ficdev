import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Inject,
  NotFoundException,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { z } from 'zod';
import { AnexoService } from '../anexo/anexo.service.js';
import { EnvService } from '../../config/env.service.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ANEXO_RECEBIDO, AVISOS_ANEXO } from './anexo-avisos.js';
import {
  AudioService,
  AVISOS_AUDIO,
  TETO_AUDIO_BYTES,
} from './audio.service.js';
import { temUrgencia } from './conversa.js';
import { ConversaService } from './conversa.service.js';
import { fluxoN8n } from './fluxo-n8n.js';
import { ipDoCidadao } from './ip-cidadao.js';
import { gerarMinuta } from './minuta.js';

const sessao = z.uuidv4();
const mensagem = z.object({
  sessao,
  mensagem: z.uuidv4(),
  texto: z.string().trim().min(1).max(4000),
});
const soSessao = z.object({ sessao });
const audioWeb = z.object({ sessao, mensagem: z.uuidv4() });
const anexo = z.object({
  sessao,
  mensagem: z.uuidv4(),
  tipo: z.enum(['IMAGEM', 'VIDEO']),
});
/** Teto do chat web (decisão do usuário): 50 MB. A duração máxima (5 min) é conferida pelo backend-python. */
const TETO_ANEXO_BYTES = 50 * 1024 * 1024;
const AVISO_GRANDE = 'O arquivo passa de 50 MB. Envie um menor.';
const AVISO_LIMITE_IP =
  'Muitas mensagens em pouco tempo. Aguarde alguns minutos e tente de novo.';

function validar<T>(schema: z.ZodType<T>, corpo: unknown): T {
  const dados = schema.safeParse(corpo);
  if (!dados.success) throw new BadRequestException('Entrada inválida.');
  return dados.data;
}

/**
 * Chat web (F-23): a mesma conversa do WhatsApp (`ConversaService`), sem telefone.
 * Quem chama é o servidor do Next.js, com o token do chatbot: o navegador nunca o vê.
 */
@Public()
@UseGuards(ChatbotGuard)
@Controller('chatbot/web')
export class WebController {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(ConversaService) private readonly conversa: ConversaService,
    @Inject(AnexoService) private readonly anexos: AnexoService,
    @Inject(AudioService) private readonly audio: AudioService,
  ) {}

  @Post('mensagem')
  @HttpCode(200)
  async enviar(@Body() corpo: unknown, @Req() req: Request) {
    const dados = validar(mensagem, corpo);
    // O IP real chega pelo Streamlit (rede interna). A urgência nunca é barrada.
    if (
      !temUrgencia(dados.texto) &&
      !(await this.conversa.dentroDoLimiteDoIp(ipDoCidadao(req)))
    )
      throw new HttpException(AVISO_LIMITE_IP, HttpStatus.TOO_MANY_REQUESTS);
    const hmlKey = this.env.get('WA_N8N_HEADER_KEY');
    if (!hmlKey)
      throw new ServiceUnavailableException('Atendimento indisponível.');
    const { duvida, orquestrar } = fluxoN8n({
      canal: 'WEB',
      hmlKey,
      sessionId: dados.sessao,
      messageId: dados.mensagem,
      texto: dados.texto,
      urlDuvida: this.env.get('WA_N8N_WEBHOOK_URL'),
    });
    let resposta: string;
    try {
      resposta = await this.conversa.responder(
        dados.sessao,
        dados.mensagem,
        dados.texto,
        duvida,
        orquestrar,
        undefined,
        { web: true },
      );
    } catch {
      throw new BadGatewayException('Falha no atendimento.');
    }
    return {
      resposta,
      minuta: !!(await this.conversa.lerMinuta(dados.sessao)),
    };
  }

  /**
   * Áudio do chat web: vira mensagem de texto (transcrição) e segue o mesmo fluxo.
   * O arquivo vem cru no corpo; em denúncia fica como evidência, nos outros casos é apagado.
   */
  @Post('audio')
  @HttpCode(200)
  async receberAudio(@Query() consulta: unknown, @Req() req: Request) {
    const dados = validar(audioWeb, consulta);
    const recusa = (resposta: string) => ({
      resposta,
      aceito: false,
      minuta: false,
    });
    if (Number(req.headers['content-length'] ?? 0) > TETO_AUDIO_BYTES)
      return recusa(
        await this.conversa.avisarAudio(dados.sessao, AVISOS_AUDIO.GRANDE),
      );
    if (!(await this.conversa.dentroDoLimiteDoIp(ipDoCidadao(req))))
      throw new HttpException(AVISO_LIMITE_IP, HttpStatus.TOO_MANY_REQUESTS);
    const hmlKey = this.env.get('WA_N8N_HEADER_KEY');
    if (!hmlKey)
      throw new ServiceUnavailableException('Atendimento indisponível.');
    let baixado;
    try {
      baixado = await this.anexos.baixarDoWeb(req, TETO_AUDIO_BYTES);
    } catch {
      throw new BadGatewayException('Falha no atendimento.');
    }
    if (!baixado.ok)
      return recusa(
        await this.conversa.avisarAudio(
          dados.sessao,
          baixado.motivo === 'GRANDE'
            ? AVISOS_AUDIO.GRANDE
            : baixado.motivo === 'DISCO'
              ? AVISOS_AUDIO.DISCO
              : AVISOS_AUDIO.FALHOU,
        ),
      );
    let resultado;
    try {
      resultado = await this.audio.atender({
        sessaoRef: dados.sessao,
        origemId: dados.mensagem,
        canal: 'WEB',
        temporario: baixado.temporario,
        responder: (texto) => {
          const { duvida, orquestrar } = fluxoN8n({
            canal: 'WEB',
            hmlKey,
            sessionId: dados.sessao,
            messageId: dados.mensagem,
            texto,
            urlDuvida: this.env.get('WA_N8N_WEBHOOK_URL'),
          });
          return this.conversa.responder(
            dados.sessao,
            dados.mensagem,
            texto,
            duvida,
            orquestrar,
            undefined,
            { web: true },
          );
        },
      });
    } catch {
      throw new BadGatewayException('Falha no atendimento.');
    }
    return {
      resposta: resultado.resposta,
      transcricao: resultado.transcricao ?? null,
      aceito: resultado.transcricao !== undefined,
      minuta: !!(await this.conversa.lerMinuta(dados.sessao)),
    };
  }

  /**
   * Anexo do chat web: o mesmo fluxo do WhatsApp (coleta ativa, ciência dada, sem denúncia,
   * tipo real conferido, disco). O arquivo vem cru no corpo; o Streamlit só o repassa.
   */
  @Post('anexo')
  @HttpCode(200)
  async receberAnexo(@Query() consulta: unknown, @Req() req: Request) {
    const dados = validar(anexo, consulta);
    const recusa = (resposta: string) => ({ resposta, aceito: false });
    if (Number(req.headers['content-length'] ?? 0) > TETO_ANEXO_BYTES)
      return recusa(AVISO_GRANDE);
    const situacao = await this.conversa.situacaoParaAnexo(
      dados.sessao,
      dados.tipo,
    );
    if (situacao !== 'ok') return recusa(AVISOS_ANEXO[situacao]);
    const inicio = Date.now();
    let resultado;
    try {
      resultado = await this.anexos.receberDoWeb(
        {
          sessaoRef: dados.sessao,
          origemId: dados.mensagem,
          categoria: dados.tipo,
        },
        req,
        TETO_ANEXO_BYTES,
      );
    } catch {
      throw new BadGatewayException('Falha no atendimento.');
    }
    if (!resultado.ok)
      return recusa(
        resultado.motivo === 'GRANDE'
          ? AVISO_GRANDE
          : AVISOS_ANEXO[resultado.motivo],
      );
    const final = await this.conversa.conciliarAnexo(dados.sessao, inicio);
    return { resposta: final ?? ANEXO_RECEBIDO, aceito: true };
  }

  /** A coleta ainda vale? Depois de 10 minutos sem mensagem, não. */
  @Get('estado')
  async estado(@Query() consulta: unknown) {
    const dados = validar(soSessao, consulta);
    return { ativa: await this.conversa.coletaAtiva(dados.sessao) };
  }

  /** "Apagar esta conversa": descarta a coleta não confirmada. */
  @Post('apagar')
  @HttpCode(200)
  async apagar(@Body() corpo: unknown) {
    await this.conversa.apagar(validar(soSessao, corpo).sessao);
    return { apagada: true };
  }

  /** Minuta em PDF da solicitação que esta sessão registrou. */
  @Get('minuta')
  @Header('Content-Type', 'application/pdf')
  @Header('Cache-Control', 'no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async minuta(@Query() consulta: unknown) {
    const dados = await this.conversa.lerMinuta(
      validar(soSessao, consulta).sessao,
    );
    if (!dados) throw new NotFoundException('Minuta indisponível.');
    const token = this.env.get('CHATBOT_API_TOKEN');
    if (!token) throw new ServiceUnavailableException();
    try {
      const pdf = await gerarMinuta(
        {
          url: this.env.get('PYTHON_API_URL') ?? 'http://backend-python:8000',
          token,
        },
        dados,
      );
      return new StreamableFile(Buffer.from(await pdf.arrayBuffer()));
    } catch {
      throw new BadGatewayException('Minuta indisponível.');
    }
  }
}
