import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';
import { ConversaService } from './conversa.service.js';
import { enviarTexto } from './enviar-texto.js';
import { WhatsappCanalService } from './whatsapp-canal.service.js';

const INTERVALO_MS = 30_000;

/** Relógio do encerramento automático. Vale mesmo com o n8n fora do ar. */
@Injectable()
export class InatividadeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(InatividadeService.name);
  private relogio?: NodeJS.Timeout;

  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(ConversaService) private readonly conversa: ConversaService,
    @Inject(WhatsappCanalService) private readonly canal: WhatsappCanalService,
  ) {}

  onModuleInit() {
    this.relogio = setInterval(() => void this.verificar(), INTERVALO_MS);
    this.relogio.unref();
  }

  onModuleDestroy() {
    clearInterval(this.relogio);
  }

  async verificar() {
    try {
      await this.conversa.encerrarInativos((destino, mensagem) =>
        this.avisar(destino, mensagem),
      );
    } catch (erro) {
      // Sem a mensagem do erro: ela pode citar o destinatário.
      this.logger.error(
        `Falha ao encerrar atendimentos (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      );
    }
  }

  private async avisar(destino: string, mensagem: string) {
    const versao = this.env.get('WA_GRAPH_VERSION');
    const { phoneNumberId: phoneId, token } = await this.canal.credenciais();
    if (!versao || !phoneId || !token) return;
    const enviado = await enviarTexto(
      { versao, phoneId, token },
      destino,
      mensagem,
    );
    if (!enviado.ok) throw new Error('Aviso não confirmado.');
  }
}
