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
import { IaService } from '../ia/ia.service.js';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { BuscarTrechosDto } from '../rag/dto/buscar-trechos.dto.js';
import { RagService } from '../rag/rag.service.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ConversaService } from './conversa.service.js';

const sessao = z.uuid();
const registro = z.object({ sessao });
const canal = z.enum(['WHATSAPP', 'WEB']).catch('WHATSAPP');
// Só texto curto vai à OpenAI: relato longo (possível denúncia) nunca.
const classificacao = z.object({ canal, texto: z.string().min(1).max(120) });
const duvida = z.object({
  canal,
  pergunta: z.string().min(1).max(1000),
  trechos: z
    .array(
      z.object({
        titulo: z.string().max(300),
        texto: z.string().max(6000),
        origem: z
          .object({
            pagina: z.number().int().positive().optional(),
            linha: z.number().int().positive().optional(),
            paragrafo: z.number().int().positive().optional(),
            tabela: z.number().int().positive().optional(),
            aba: z.string().max(120).optional(),
          })
          .nullish(),
      }),
    )
    .max(5),
});
const consulta = z.object({
  sessao,
  protocolo: z.string().min(1).max(500),
  canal,
});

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
        dados.canal === 'WEB',
      ),
    };
  }

  /** F-22: só classifica o texto (mascarado aqui). Falha vira `{ ok: false }` e o n8n cai no menu. */
  @Post('classificar')
  @HttpCode(200)
  async classificar(@Body() corpo: unknown) {
    const dados = validar(classificacao, corpo);
    const resultado = await this.ia.classificar(dados.canal, dados.texto);
    return resultado ? { ok: true, ...resultado } : { ok: false };
  }

  /** F-20: resposta gerada só dos trechos. `{ ok: false }` mantém o trecho cru. */
  @Post('responder-duvida')
  @HttpCode(200)
  async responderDuvida(@Body() corpo: unknown) {
    const dados = validar(duvida, corpo);
    const mensagem = await this.ia.responderDuvida(
      dados.canal,
      dados.pergunta,
      dados.trechos,
    );
    return mensagem ? { ok: true, mensagem } : { ok: false };
  }
}
