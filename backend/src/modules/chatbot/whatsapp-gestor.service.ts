import { createHash, randomUUID } from 'node:crypto';
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';
import { assinaturaBiano } from './biano.js';
import {
  WhatsappCanalService,
  type CanalMeta,
} from './whatsapp-canal.service.js';
import {
  cadastroMeta,
  configurarNumeroMeta,
  confirmarNumeroMeta,
  trocarCodigoMeta,
} from './whatsapp-meta.js';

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
    @Inject(WhatsappCanalService) private readonly canal: WhatsappCanalService,
  ) {}

  private configuracao() {
    const webhook = urlHttps(this.env.get('WA_PUBLIC_WEBHOOK_URL'));
    const base = urlHttps(this.env.get('BIANO_ROUTE_ADMIN_URL'));
    const segredo = this.env.get('BIANO_ROUTE_ADMIN_SECRET');
    const versao = this.env.get('WA_GRAPH_VERSION');
    const valores = {
      WA_PUBLIC_WEBHOOK_URL: webhook?.href,
      BIANO_ROUTE_ADMIN_URL: base?.href,
      BIANO_ROUTE_ADMIN_SECRET: segredo,
      WA_PROXY_SHARED_SECRET: this.env.get('WA_PROXY_SHARED_SECRET'),
      WA_SESSION_SECRET: this.env.get('WA_SESSION_SECRET'),
      WA_TEST_NUMBERS: this.env.get('WA_TEST_NUMBERS'),
      WA_N8N_HEADER_KEY: this.env.get('WA_N8N_HEADER_KEY'),
      WA_GRAPH_VERSION: versao,
    };
    const pendencias = Object.entries(valores)
      .filter(([, valor]) => !valor)
      .map(([nome]) => nome);
    return { webhook, base, segredo, versao, pendencias };
  }

  private rotaConfigurada() {
    const config = this.configuracao();
    const { webhook, base, segredo, versao, pendencias } = config;
    if (pendencias.length || !webhook || !base || !segredo || !versao)
      throw new ServiceUnavailableException(
        'Conclua a configuração do WhatsApp no GitHub Actions.',
      );
    return { webhook, base, segredo, versao };
  }

  private meta() {
    const appId = this.env.get('WA_META_APP_ID');
    const configId = this.env.get('WA_META_CONFIG_ID');
    const appSecret = this.env.get('WA_META_APP_SECRET');
    if (appId && configId && appSecret && this.env.get('WA_META_STORAGE_KEY'))
      return { appId, configId, appSecret };
  }

  private chaveRota(phoneNumberId: string, webhook: URL, base: URL) {
    const id = createHash('sha256')
      .update(JSON.stringify([phoneNumberId, webhook.href, base.href]))
      .digest('hex');
    return `chatbot:wa:rota:${id}`;
  }

  async status() {
    const { phoneNumberId, token } = await this.canal.credenciais();
    const { webhook, base, versao, pendencias } = this.configuracao();
    const meta = this.meta();
    const pendente = await this.canal.ler('pendente');
    const sincronizadoEm =
      phoneNumberId && webhook && base
        ? await this.redis.client.get(
            this.chaveRota(phoneNumberId, webhook, base),
          )
        : null;
    return {
      phoneNumberId: phoneNumberId ?? null,
      webhook: webhook?.href ?? null,
      pendencias: [
        ...pendencias,
        ...(!meta && !pendente && !phoneNumberId ? ['WA_PHONE_NUMBER_ID'] : []),
        ...(!meta && !pendente && !token ? ['WA_META_ACCESS_TOKEN'] : []),
      ],
      sincronizadoEm,
      cadastroPendente: pendente?.phoneNumberId ?? null,
      cadastroMeta:
        meta && versao && !pendencias.length
          ? { appId: meta.appId, configId: meta.configId, versao }
          : null,
      configuracaoManualPronta: Boolean(
        phoneNumberId && token && !pendencias.length,
      ),
    };
  }

  async conectar() {
    return this.comTrava(async () => {
      const config = this.rotaConfigurada();
      const pendente = await this.canal.ler('pendente');
      if (pendente) return this.concluirCadastro(pendente, config);
      const { phoneNumberId, token } = await this.canal.credenciais();
      if (!phoneNumberId || !token)
        throw new ServiceUnavailableException(
          'Configure um número e um token ou use o Cadastro Integrado.',
        );
      return this.sincronizarRota(phoneNumberId, config);
    });
  }

  async cadastrarMeta(entrada: unknown) {
    const cadastro = cadastroMeta.safeParse(entrada);
    if (!cadastro.success)
      throw new BadRequestException('Dados do Cadastro Integrado inválidos.');

    return this.comTrava(async () => {
      const meta = this.meta();
      if (!meta)
        throw new ServiceUnavailableException(
          'Configure o Cadastro Integrado da Meta no GitHub Actions.',
        );
      const config = this.rotaConfigurada();
      const { phoneNumberId, wabaId, coexistente } = cadastro.data;
      const ativo = await this.canal.credenciais();
      if (ativo.phoneNumberId && ativo.phoneNumberId !== phoneNumberId)
        throw new ConflictException(
          'Selecione o número deste canal. A troca de número requer a desvinculação da rota anterior.',
        );
      const pendente = await this.canal.ler('pendente');
      if (pendente)
        throw new ConflictException(
          'Retome o cadastro pendente antes de iniciar outro.',
        );
      if (!coexistente && !this.env.get('WA_META_REGISTRATION_PIN'))
        throw new ServiceUnavailableException(
          'Configure o PIN de registro do número antes de cadastrar um número novo.',
        );
      const token = await trocarCodigoMeta(cadastro.data, {
        ...meta,
        versao: config.versao,
      });
      await confirmarNumeroMeta(cadastro.data, config.versao, token);
      const canal = {
        phoneNumberId,
        wabaId,
        token,
        registrado: coexistente,
        inscrito: false,
      };
      await this.canal.salvarPendente(canal);
      return this.concluirCadastro(canal, config);
    });
  }

  /** Remove o canal do portal. Rota de outro sistema no Biano não é tocada. */
  async apagar() {
    return this.comTrava(async () => {
      const config = this.rotaConfigurada();
      // Um registro ilegível também precisa poder ser apagado.
      const canais = await Promise.all(
        (['pendente', 'ativo'] as const).map((tipo) =>
          this.canal.ler(tipo).catch(() => undefined),
        ),
      );
      const numeros = new Set(
        canais.flatMap((canal) => (canal ? [canal.phoneNumberId] : [])),
      );
      for (const phoneNumberId of numeros) {
        const { status, ok } = await this.chamarBiano(
          `disconnect/${phoneNumberId}`,
          { phoneNumberId, source: 'saude-integrada-mt' },
          config,
        );
        // 403/409: o número é reservado ou a rota pertence a outro sistema.
        if (!ok && status !== 403 && status !== 409)
          throw new BadGatewayException(
            `O Biano recusou a desconexão (HTTP ${status}).`,
          );
        await this.redis.client.del(
          this.chaveRota(phoneNumberId, config.webhook, config.base),
        );
      }
      await this.canal.apagar();
      return { apagado: true };
    });
  }

  private async concluirCadastro(
    canal: CanalMeta,
    config: ReturnType<WhatsappGestorService['rotaConfigurada']>,
  ) {
    if (!canal.registrado) {
      const pin = this.env.get('WA_META_REGISTRATION_PIN');
      if (!pin)
        throw new ServiceUnavailableException(
          'Configure o PIN de registro do número.',
        );
      await configurarNumeroMeta(
        config.versao,
        `${canal.phoneNumberId}/register`,
        canal.token,
        'A Meta recusou o registro do número. Confira o PIN e tente retomar o cadastro.',
        { messaging_product: 'whatsapp', pin },
      );
      canal.registrado = true;
      await this.canal.salvarPendente(canal);
    }
    if (!canal.inscrito) {
      await configurarNumeroMeta(
        config.versao,
        `${canal.wabaId}/subscribed_apps`,
        canal.token,
        'Não foi possível inscrever o app no WhatsApp Business. Tente retomar o cadastro.',
      );
      canal.inscrito = true;
      await this.canal.salvarPendente(canal);
    }
    const resultado = await this.sincronizarRota(canal.phoneNumberId, config);
    await this.canal.ativar(canal);
    return resultado;
  }

  private async comTrava<T>(operacao: () => Promise<T>): Promise<T> {
    const trava = 'chatbot:wa:gestor:trava';
    const dono = randomUUID();
    if (!(await this.redis.client.set(trava, dono, 'EX', 90, 'NX')))
      throw new ConflictException(
        'O canal do WhatsApp já está sendo configurado.',
      );
    try {
      return await operacao();
    } finally {
      await this.redis.client.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end",
        1,
        trava,
        dono,
      );
    }
  }

  private async chamarBiano(
    rota: string,
    dados: Record<string, string>,
    { base, segredo }: ReturnType<WhatsappGestorService['rotaConfigurada']>,
  ) {
    const corpo = JSON.stringify(dados);
    const timestamp = String(Math.floor(Date.now() / 1000));
    const endpoint = `${base.href.replace(/\/+$/, '')}/integrations/webhook-routes/${rota}`;
    try {
      return await fetch(endpoint, {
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
      throw new BadGatewayException('O Biano não respondeu à solicitação.');
    }
  }

  private async sincronizarRota(
    phoneNumberId: string,
    config: ReturnType<WhatsappGestorService['rotaConfigurada']>,
  ) {
    const { webhook, base } = config;
    const resposta = await this.chamarBiano(
      'connect',
      {
        phoneNumberId,
        targetUrl: webhook.href,
        label: 'Saúde Integrada MT',
        source: 'saude-integrada-mt',
      },
      config,
    );
    if (!resposta.ok)
      throw new BadGatewayException(
        `O Biano recusou a sincronização (HTTP ${resposta.status}).`,
      );
    const sincronizadoEm = new Date().toISOString();
    await this.redis.client.set(
      this.chaveRota(phoneNumberId, webhook, base),
      sincronizadoEm,
    );
    return { sincronizadoEm };
  }
}
