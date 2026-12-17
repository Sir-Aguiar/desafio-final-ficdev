import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service.js';

export type CanalDeUso = 'WHATSAPP' | 'WEB' | 'SISTEMA';

export type UsoOpenAi = {
  canal: CanalDeUso;
  workflow: string;
  etapa: string;
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  custoEstimadoUsd: number;
  duracaoMs: number;
  sucesso: boolean;
  codigoErro?: string;
  versaoPrompt: string;
};

/** F-21: uma linha por chamada. Sem texto, resposta, telefone, protocolo ou sessão. */
@Injectable()
export class UsoOpenAiService {
  private readonly logger = new Logger(UsoOpenAiService.name);

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  /** Falha de registro nunca derruba o atendimento. */
  async registrar(uso: UsoOpenAi) {
    try {
      await this.prisma.usoOpenAi.create({
        data: { ...uso, codigoErro: uso.codigoErro ?? null },
      });
    } catch (erro) {
      this.logger.error(
        `Falha ao registrar uso da OpenAI (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
  }
}
