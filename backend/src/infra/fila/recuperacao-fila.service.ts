import {
  Inject,
  Injectable,
  Logger,
  type OnModuleDestroy,
} from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ApplicationError } from '../../common/errors/application-error.js';
import { RedisService } from '../redis/redis.service.js';

export const FILA_RECUPERACAO = 'auth:recuperacao-senha';
export const GRUPO_RECUPERACAO = 'email';
export type PedidoNaFila = { id: string; pedidoId: string; tentativas: number };
const limitar = `local n = redis.call('INCR', KEYS[1]); if n == 1 then redis.call('EXPIRE', KEYS[1], 900) end; return n`;
const concluir = `redis.call('XACK', KEYS[1], ARGV[1], ARGV[2]); return redis.call('XDEL', KEYS[1], ARGV[2])`;

async function noPrazo<T>(operacao: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operacao,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error('Prazo da fila excedido.')),
          5000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

@Injectable()
export class RecuperacaoFilaService implements OnModuleDestroy {
  private readonly logger = new Logger(RecuperacaoFilaService.name);
  private leitor?: Redis;
  constructor(@Inject(RedisService) private readonly redis: RedisService) {}

  async verificarLimite(tipo: 'email' | 'token', hash: string, maximo: number) {
    let quantidade: unknown;
    try {
      quantidade = await noPrazo(
        this.redis.client.eval(limitar, 1, `auth:limite:${tipo}:${hash}`),
      );
    } catch {
      throw new ApplicationError(
        503,
        'Recuperação indisponível. Tente novamente mais tarde.',
      );
    }
    if (Number(quantidade) > maximo) {
      throw new ApplicationError(
        429,
        'Muitas tentativas. Aguarde 15 minutos e tente novamente.',
      );
    }
  }

  async publicar(pedidoId: string) {
    try {
      await noPrazo(
        this.redis.client.xadd(FILA_RECUPERACAO, '*', 'pedidoId', pedidoId),
      );
    } catch {
      throw new ApplicationError(
        503,
        'Recuperação indisponível. Tente novamente mais tarde.',
      );
    }
  }

  async iniciar() {
    if (this.leitor) return;
    try {
      await this.redis.client.xgroup(
        'CREATE',
        FILA_RECUPERACAO,
        GRUPO_RECUPERACAO,
        '0',
        'MKSTREAM',
      );
    } catch (erro) {
      if (!(erro instanceof Error && erro.message.includes('BUSYGROUP')))
        throw erro;
    }
    this.leitor = this.redis.client.duplicate({ commandTimeout: 7000 });
    this.leitor.on('error', () =>
      this.logger.warn('Conexão de leitura da recuperação indisponível.'),
    );
  }

  async ler(consumidor: string): Promise<PedidoNaFila | null> {
    const leitor = this.leitor;
    if (!leitor) return null;
    // XPENDING fornece o número persistido de entregas, inclusive após reinício.
    const pendentes = (await leitor.xpending(
      FILA_RECUPERACAO,
      GRUPO_RECUPERACAO,
      'IDLE',
      60_000,
      '-',
      '+',
      1,
    )) as [string, string, number, number][];
    let entrada: [string, string[]] | undefined;
    let tentativas = 1;
    if (pendentes.length) {
      const [id, , , entregas] = pendentes[0];
      const reivindicadas = (await leitor.xclaim(
        FILA_RECUPERACAO,
        GRUPO_RECUPERACAO,
        consumidor,
        60_000,
        id,
      )) as [string, string[]][];
      entrada = reivindicadas[0];
      tentativas = entregas + 1;
    }
    if (!entrada) {
      const resposta = (await leitor.xreadgroup(
        'GROUP',
        GRUPO_RECUPERACAO,
        consumidor,
        'COUNT',
        1,
        'BLOCK',
        1000,
        'STREAMS',
        FILA_RECUPERACAO,
        '>',
      )) as [string, [string, string[]][]][] | null;
      entrada = resposta?.[0]?.[1]?.[0];
      tentativas = 1;
    }
    if (!entrada) return null;
    const [id, campos] = entrada;
    const indice = campos.indexOf('pedidoId');
    const pedidoId = indice >= 0 ? campos[indice + 1] : '';
    return { id, pedidoId, tentativas };
  }

  async confirmar(id: string) {
    await noPrazo(
      this.redis.client.eval(
        concluir,
        1,
        FILA_RECUPERACAO,
        GRUPO_RECUPERACAO,
        id,
      ),
    );
  }

  onModuleDestroy() {
    this.leitor?.disconnect();
  }
}
