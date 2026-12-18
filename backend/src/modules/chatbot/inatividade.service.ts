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
import { RedisService } from '../../infra/redis/redis.service.js';
import { ChatbotRepository } from './repositories/chatbot.repository.js';
import {
  IDADE_MAXIMA_MS,
  MAX_TENTATIVAS,
  chaveDaJanela,
  janelaAberta,
  lerContato,
  mensagemDeEntrega,
  podeTentarDeNovo,
} from './entrega-whatsapp.js';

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
    @Inject(RedisService) private readonly redis: RedisService,
    @Inject(ChatbotRepository) private readonly repositorio: ChatbotRepository,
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
    await this.entregarRespostas().catch((erro) =>
      this.logger.error(
        `Falha ao entregar respostas (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
      ),
    );
  }

  /**
   * Avisa pelo WhatsApp as respostas publicadas. Falha não afeta a publicação:
   * o registro por versão garante um aviso só, com limite de tentativas.
   */
  async entregarRespostas(agora = Date.now()) {
    const pendentes = await this.repositorio.listarEntregasPendentes(
      new Date(agora - IDADE_MAXIMA_MS),
      20,
    );
    for (const p of pendentes) {
      try {
        const entrega =
          p.entrega ??
          (await this.repositorio.reservarEntrega(
            p.processoId,
            p.versao,
            p.evento,
          ));
        if (!podeTentarDeNovo(entrega, agora)) continue;
        // Denúncia e manifestação sigilosa: sem aviso, para não expor o sigilo.
        if (p.sigiloso) {
          await this.repositorio.concluirEntrega(
            entrega.id,
            'SEM_CANAL',
            'SIGILO',
          );
          continue;
        }
        const contato = lerContato(
          await this.redis.client.get(chaveDaJanela(p.sessaoRef)),
        );
        if (!contato)
          await this.repositorio.concluirEntrega(entrega.id, 'SEM_CANAL');
        else if (!janelaAberta(contato, agora))
          await this.repositorio.concluirEntrega(entrega.id, 'FORA_DA_JANELA');
        else
          await this.enviarAviso(
            entrega,
            contato.de,
            mensagemDeEntrega(p.protocolo, p.manifestacao),
          );
      } catch (erro) {
        // Sem a mensagem do erro: ela pode citar o destinatário.
        this.logger.error(
          `Falha ao registrar entrega (${erro instanceof Error ? erro.name : 'desconhecida'}).`,
        );
      }
    }
  }

  private async enviarAviso(
    entrega: { id: string; tentativas: number },
    destino: string,
    mensagem: string,
  ) {
    if (
      !(await this.repositorio.iniciarTentativa(entrega.id, entrega.tentativas))
    )
      return;
    let codigo: string | null = null;
    try {
      await this.avisar(destino, mensagem, true);
    } catch (erro) {
      codigo = erro instanceof Error ? erro.message : 'ERRO_ENVIO';
    }
    if (!codigo) return this.repositorio.concluirEntrega(entrega.id, 'ENVIADA');
    if (entrega.tentativas + 1 >= MAX_TENTATIVAS)
      return this.repositorio.concluirEntrega(entrega.id, 'FALHOU', codigo);
    await this.repositorio.falharTentativa(entrega.id, codigo);
  }

  private async avisar(destino: string, mensagem: string, estrito = false) {
    const versao = this.env.get('WA_GRAPH_VERSION');
    const { phoneNumberId: phoneId, token } = await this.canal.credenciais();
    if (!versao || !phoneId || !token) {
      if (estrito) throw new Error('CANAL_NAO_CONFIGURADO');
      return;
    }
    const enviado = await enviarTexto(
      { versao, phoneId, token },
      destino,
      mensagem,
    ).catch(() => {
      throw new Error('REDE');
    });
    if (!enviado.ok) throw new Error(`HTTP_${enviado.status}`);
  }
}
