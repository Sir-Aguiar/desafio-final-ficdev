import { createHash, randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { assinaturaBiano } from './biano.js';

function urlHttps(valor: string | undefined) {
  if (!valor) return;
  const url = new URL(valor);
  if (!url.username && !url.password && !url.search && !url.hash) return url;
}

@Injectable()
export class WhatsappGestorService {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  private configuracao() {
    const phoneNumberId = this.env.get('WA_PHONE_NUMBER_ID');
    const webhook = urlHttps(this.env.get('WA_PUBLIC_WEBHOOK_URL'));
    const base = urlHttps(this.env.get('BIANO_ROUTE_ADMIN_URL'));
    const segredo = this.env.get('BIANO_ROUTE_ADMIN_SECRET');
    const valores = {
      WA_PHONE_NUMBER_ID: phoneNumberId,
      WA_PUBLIC_WEBHOOK_URL: webhook?.href,
      BIANO_ROUTE_ADMIN_URL: base?.href,
      BIANO_ROUTE_ADMIN_SECRET: segredo,
      WA_PROXY_SHARED_SECRET: this.env.get('WA_PROXY_SHARED_SECRET'),
      WA_SESSION_SECRET: this.env.get('WA_SESSION_SECRET'),
      WA_TEST_NUMBERS: this.env.get('WA_TEST_NUMBERS'),
      WA_N8N_HEADER_KEY: this.env.get('WA_N8N_HEADER_KEY'),
      WA_META_ACCESS_TOKEN: this.env.get('WA_META_ACCESS_TOKEN'),
      WA_GRAPH_VERSION: this.env.get('WA_GRAPH_VERSION'),
    };
    const pendencias = Object.entries(valores)
      .filter(([, valor]) => !valor)
      .map(([nome]) => nome);
    return { phoneNumberId, webhook, base, segredo, pendencias };
  }

  private chaveRota(phoneNumberId: string, webhook: URL, base: URL) {
    const id = createHash('sha256')
      .update(JSON.stringify([phoneNumberId, webhook.href, base.href]))
      .digest('hex');
    return `chatbot:wa:rota:${id}`;
  }

  async status() {
    const { phoneNumberId, webhook, base, pendencias } = this.configuracao();
    const sincronizado =
      phoneNumberId && webhook && base
        ? await this.redis.client.get(
            this.chaveRota(phoneNumberId, webhook, base),
          )
        : null;
    return {
      phoneNumberId: phoneNumberId ?? null,
      webhook: webhook?.href ?? null,
      pendencias,
      sincronizadoEm: sincronizado,
    };
  }

  async conectar() {
    const { phoneNumberId, webhook, base, segredo, pendencias } =
      this.configuracao();
    if (pendencias.length || !phoneNumberId || !webhook || !base || !segredo) {
      throw new ServiceUnavailableException(
        'Conclua a configuração do WhatsApp no GitHub Actions.',
      );
    }

    const chaveRota = this.chaveRota(phoneNumberId, webhook, base);
    const trava = `${chaveRota}:trava`;
    const dono = randomUUID();
    if (!(await this.redis.client.set(trava, dono, 'EX', 30, 'NX'))) {
      throw new ConflictException(
        'A rota do WhatsApp já está sendo sincronizada.',
      );
    }
    try {
      const corpo = JSON.stringify({
        phoneNumberId,
        targetUrl: webhook.href,
        label: 'Saúde Integrada MT',
        source: 'saude-integrada-mt',
      });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const endpoint = `${base.href.replace(/\/+$/, '')}/integrations/webhook-routes/connect`;
      let resposta: Response;
      try {
        resposta = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Route-Timestamp': timestamp,
            'X-Route-Signature': assinaturaBiano(corpo, timestamp, segredo),
          },
          body: corpo,
          redirect: 'error',
          signal: AbortSignal.timeout(8_000),
        });
      } catch {
        throw new BadGatewayException(
          'O Biano não respondeu à tentativa de sincronização.',
        );
      }
      if (!resposta.ok) {
        throw new BadGatewayException(
          `O Biano recusou a sincronização (HTTP ${resposta.status}).`,
        );
      }
      const sincronizadoEm = new Date().toISOString();
      await this.redis.client.set(chaveRota, sincronizadoEm);
      return { sincronizadoEm };
    } finally {
      await this.redis.client.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end",
        1,
        trava,
        dono,
      );
    }
  }
}
