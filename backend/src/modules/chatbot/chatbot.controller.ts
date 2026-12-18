import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Inject,
  Post,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { Public } from '../auth/guards/jwt-auth.guard.js';
import { ChatbotGuard } from './chatbot.guard.js';
import { ChatbotService } from './chatbot.service.js';
import {
  chaveIdempotencia,
  cpfDoCorpo,
  envelopeAtendimento,
  manifestacao,
  minutaSolicitacao,
} from './contratos.js';

function validar<T extends z.ZodType>(
  schema: T,
  entrada: unknown,
): z.output<T> {
  const parsed = schema.safeParse(entrada);
  if (!parsed.success) {
    throw new BadRequestException(
      parsed.error.issues.map((e) => ({
        campo: e.path.join('.'),
        mensagem: e.message,
      })),
    );
  }
  return parsed.data;
}

@Public()
@Controller('v1')
@UseGuards(ChatbotGuard)
export class ChatbotController {
  constructor(
    @Inject(ChatbotService) private readonly chatbot: ChatbotService,
  ) {}

  @Post('atendimentos')
  atendimento(
    @Headers('idempotency-key') chave: string,
    @Body() body: unknown,
  ) {
    const dados = validar(envelopeAtendimento, body);
    return this.chatbot.registrar(validar(chaveIdempotencia, chave), {
      atendimentoId: dados.atendimento_id,
      servico: dados.classificacao.servico_codigo,
      macrofluxo: dados.classificacao.macrofluxo,
      tipo: 'ATENDIMENTO',
      regraCpf: 'NAO_ACEITA',
      cpf: cpfDoCorpo(dados),
      canal: dados.canal,
      desfecho: dados.resumo_atendimento.desfecho,
      resumo: {
        canal: dados.canal,
        timestamp_inicio: dados.timestamp_inicio,
        timestamp_fim: dados.timestamp_fim,
        confianca_ia: dados.classificacao.confianca_ia,
        reclassificado: dados.classificacao.reclassificado_na_sessao,
        desfecho: dados.resumo_atendimento.desfecho,
        requer_revisao: dados.resumo_atendimento.requer_revisao_humana,
        quantidade_fontes:
          dados.resumo_atendimento.documentos_citados_rag.length,
      },
    });
  }

  @Post('solicitacoes/minutas')
  minuta(@Headers('idempotency-key') chave: string, @Body() body: unknown) {
    const dados = validar(minutaSolicitacao, body);
    return this.chatbot.registrar(validar(chaveIdempotencia, chave), {
      atendimentoId: dados.atendimento_id,
      servico: dados.servico_codigo,
      macrofluxo: 'SOLICITACAO',
      tipo: 'MINUTA',
      regraCpf: 'IDENTIFICADA',
      cpf: cpfDoCorpo(dados),
      titularRef: dados.titular_ref,
      resumo: {
        tipo_solicitacao: dados.tipo_solicitacao,
        aceite_registrado_em: dados.confirmacao_cidadao.timestamp_aceite,
        ...('documentos_ref' in dados
          ? { documentos_ref: dados.documentos_ref, alertas: dados.alertas }
          : {
              quantidade_anexos: dados.anexos.length,
              lme_dentro_90_dias:
                dados.conferencia_documental_ses03.lme_dentro_90_dias,
            }),
      },
    });
  }

  @Post('ouvidoria/manifestacoes')
  registrarManifestacao(
    @Headers('idempotency-key') chave: string,
    @Body() body: unknown,
  ) {
    const dados = validar(manifestacao, body);
    return this.chatbot.registrar(validar(chaveIdempotencia, chave), {
      atendimentoId: dados.atendimento_id,
      servico: dados.servico_codigo,
      macrofluxo: 'MANIFESTACAO',
      tipo: 'MANIFESTACAO',
      // Denúncia (anônima ou identificada) e manifestação anônima nunca têm CPF.
      regraCpf:
        dados.tipologia === 'DENUNCIA' ||
        dados.modalidade_identificacao === 'ANONIMA'
          ? 'NAO_ACEITA'
          : 'IDENTIFICADA',
      cpf: cpfDoCorpo(dados),
      titularRef: dados.titular_ref,
      resumo: {
        tipologia: dados.tipologia,
        modalidade: dados.modalidade_identificacao,
        revisar_pseudonimizacao:
          dados.modalidade_identificacao !== 'IDENTIFICADA',
        ...('relato_ref' in dados
          ? {
              relato_ref: dados.relato_ref,
              evidencias_ref: dados.evidencias_ref,
            }
          : { quantidade_evidencias: dados.evidencias_multimidia.length }),
      },
    });
  }
}
