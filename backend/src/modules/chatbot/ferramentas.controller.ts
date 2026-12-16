import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { BuscarTrechosDto } from '../rag/dto/buscar-trechos.dto.js';
import { RagService } from '../rag/rag.service.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ConversaService } from './conversa.service.js';

const sessao = z.uuid();
const registro = z.object({ sessao });
const consulta = z.object({ sessao, protocolo: z.string().min(1).max(500) });

function validar<T>(schema: z.ZodType<T>, corpo: unknown): T {
  const dados = schema.safeParse(corpo);
  if (!dados.success) throw new BadRequestException('Entrada inválida.');
  return dados.data;
}

/** Ferramentas que o n8n chama. As regras continuam no NestJS. */
@Public()
@UseGuards(ChatbotGuard)
@Controller('chatbot/ferramentas')
export class FerramentasController {
  constructor(
    @Inject(ConversaService) private readonly conversa: ConversaService,
    @Inject(RagService) private readonly rag: RagService,
  ) {}

  @Post('registrar')
  @HttpCode(200)
  async registrar(@Body() corpo: unknown) {
    const protocolo = await this.conversa.registrarConfirmado(
      validar(registro, corpo).sessao,
    );
    if (protocolo === undefined)
      throw new ConflictException('Não há resumo aguardando confirmação.');
    return protocolo === null ? { limite: true } : { protocolo };
  }

  @Post('buscar-trechos')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Busca trechos do acervo pela pergunta',
    description:
      'Vetoriza a pergunta com text-embedding-3-small e devolve os trechos mais próximos do serviço, vigentes e de documentos ativos. Documentos indexados com text-embedding-3-large não entram. Lista vazia significa que nenhum trecho passou do corte de distância. Não há URL pública da fonte: use o título.',
  })
  buscarTrechos(@Body() corpo: BuscarTrechosDto) {
    return this.rag.buscar(corpo);
  }

  @Post('consultar')
  @HttpCode(200)
  async consultar(@Body() corpo: unknown) {
    const dados = validar(consulta, corpo);
    return {
      mensagem: await this.conversa.consultar(
        dados.sessao,
        dados.protocolo.toUpperCase(),
      ),
    };
  }
}
