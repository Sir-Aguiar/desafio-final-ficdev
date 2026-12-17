import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
  Query,
  ServiceUnavailableException,
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { EnvService } from '../../config/env.service.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ConversaService } from './conversa.service.js';
import { fluxoN8n } from './fluxo-n8n.js';
import { gerarMinuta } from './minuta.js';

const sessao = z.uuidv4();
const mensagem = z.object({
  sessao,
  mensagem: z.uuidv4(),
  texto: z.string().trim().min(1).max(4000),
});
const soSessao = z.object({ sessao });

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
  ) {}

  @Post('mensagem')
  @HttpCode(200)
  async enviar(@Body() corpo: unknown) {
    const dados = validar(mensagem, corpo);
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
