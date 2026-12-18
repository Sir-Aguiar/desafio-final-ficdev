import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Header,
  HttpCode,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation } from '@nestjs/swagger';
import { z } from 'zod';
import { IaService, type UsoDaChamada } from '../ia/ia.service.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { BuscarTrechosDto } from '../rag/dto/buscar-trechos.dto.js';
import { RagService } from '../rag/rag.service.js';
import { RespostaService } from '../rag/resposta.service.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ConversaService } from './conversa.service.js';

const sessao = z.uuid();
const registro = z.object({ sessao });
const canal = z.enum(['WHATSAPP', 'WEB']).catch('WHATSAPP');
// Só texto curto vai à OpenAI: relato longo (possível denúncia) nunca.
const classificacao = z.object({ canal, texto: z.string().min(1).max(120) });
const consulta = z.object({
  sessao,
  protocolo: z.string().min(1).max(500),
  canal,
});

/**
 * JSON só com ASCII. O n8n adivinha a codificação da resposta e, com muitos
 * acentos, lê o UTF-8 como GB18030 ("terapêutica" vira "terap锚utica").
 */
function jsonAscii(dados: unknown) {
  return JSON.stringify(dados).replace(
    /[^ -~]/g,
    (letra) => `\\u${letra.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
}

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
    @Inject(IaService) private readonly ia: IaService,
    @Inject(RespostaService) private readonly resposta: RespostaService,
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
  @Header('Content-Type', 'application/json; charset=utf-8')
  async buscarTrechos(@Body() corpo: BuscarTrechosDto) {
    return jsonAscii(await this.rag.buscar(corpo));
  }

  @Post('responder')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Responde a pergunta com base nos trechos do acervo',
    description:
      'Recupera os trechos como buscar-trechos e pede ao modelo uma resposta curta, só com base neles. Sem trecho suficiente, resposta é null e o n8n orienta o canal oficial.',
  })
  @Header('Content-Type', 'application/json; charset=utf-8')
  async responder(@Body() corpo: BuscarTrechosDto) {
    return jsonAscii(await this.resposta.responder(corpo));
  }

  @Post('consultar')
  @HttpCode(200)
  async consultar(@Body() corpo: unknown) {
    const dados = validar(consulta, corpo);
    return {
      mensagem: await this.conversa.consultar(
        dados.sessao,
        dados.protocolo.toUpperCase(),
        dados.canal === 'WEB',
      ),
    };
  }

  /** F-22: só classifica o texto (mascarado aqui). Falha vira `{ ok: false }` e o n8n cai no menu. */
  @Post('classificar')
  @HttpCode(200)
  async classificar(@Body() corpo: unknown) {
    const dados = validar(classificacao, corpo);
    let uso: UsoDaChamada | undefined;
    const resultado = await this.ia.classificar(
      dados.canal,
      dados.texto,
      (u) => (uso = u),
    );
    // `uso` só leva números ao passo do replay; o n8n o repassa à trilha.
    return resultado ? { ok: true, ...resultado, uso } : { ok: false, uso };
  }
}
