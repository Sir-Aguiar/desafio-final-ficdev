import { randomUUID } from 'node:crypto';
import {
  Inject,
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { EmailService } from '../../infra/email/email.service.js';
import { RecuperacaoFilaService } from '../../infra/fila/recuperacao-fila.service.js';
import { RecuperacaoSenhaService } from './recuperacao-senha.service.js';

@Injectable()
export class RecuperacaoSenhaConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RecuperacaoSenhaConsumer.name);
  private encerrando = false;
  private execucao?: Promise<void>;
  private readonly consumidor = randomUUID();
  constructor(
    @Inject(RecuperacaoFilaService)
    private readonly fila: RecuperacaoFilaService,
    @Inject(RecuperacaoSenhaService)
    private readonly recuperacao: RecuperacaoSenhaService,
    @Inject(EmailService) private readonly email: EmailService,
  ) {}

  async onModuleInit() {
    if (!this.email.habilitado) return;
    await this.fila.iniciar();
    this.execucao = this.executar();
  }

  private async executar() {
    while (!this.encerrando) {
      try {
        const pedido = await this.fila.ler(this.consumidor);
        if (!pedido) continue;
        if (!/^[a-f0-9-]{36}$/.test(pedido.pedidoId) || pedido.tentativas > 3) {
          await this.fila.confirmar(pedido.id);
          this.logger.warn(`Entrega descartada: ${pedido.id}.`);
          continue;
        }
        try {
          await this.recuperacao.entregar(pedido.pedidoId);
          await this.fila.confirmar(pedido.id);
        } catch {
          this.logger.warn(
            `Falha na entrega ${pedido.pedidoId}; tentativa ${pedido.tentativas}/3.`,
          );
          if (pedido.tentativas >= 3) await this.fila.confirmar(pedido.id);
        }
      } catch {
        if (!this.encerrando) {
          this.logger.warn(
            'Fila de recuperação indisponível. A leitura será retomada.',
          );
          await new Promise((resolve) => setTimeout(resolve, 1000));
        }
      }
    }
  }

  async onModuleDestroy() {
    this.encerrando = true;
    await this.execucao;
  }
}
