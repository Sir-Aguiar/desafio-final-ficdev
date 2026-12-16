import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { z } from 'zod';
import { EnvService } from '../../config/env.service.js';
import { RedisService } from '../../infra/redis/redis.service.js';

const canalSchema = z.object({
  phoneNumberId: z.string().regex(/^\d{5,32}$/),
  wabaId: z.string().regex(/^\d{5,32}$/),
  token: z.string().min(1).max(8192),
  registrado: z.boolean(),
  inscrito: z.boolean(),
});
export type CanalMeta = z.infer<typeof canalSchema>;

const chaves = {
  pendente: 'chatbot:wa:meta:pendente',
  ativo: 'chatbot:wa:meta:ativo',
};

@Injectable()
export class WhatsappCanalService {
  constructor(
    @Inject(EnvService) private readonly env: EnvService,
    @Inject(RedisService) private readonly redis: RedisService,
  ) {}

  private chave() {
    const chave = this.env.get('WA_META_STORAGE_KEY');
    if (!chave)
      throw new ServiceUnavailableException(
        'Configure a chave de armazenamento da Meta.',
      );
    return Buffer.from(chave, 'hex');
  }

  async ler(tipo: keyof typeof chaves): Promise<CanalMeta | undefined> {
    const valor = await this.redis.client.get(chaves[tipo]);
    if (!valor) return;
    try {
      const bytes = Buffer.from(valor, 'base64');
      const decipher = createDecipheriv(
        'aes-256-gcm',
        this.chave(),
        bytes.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from(chaves[tipo]));
      decipher.setAuthTag(bytes.subarray(12, 28));
      return canalSchema.parse(
        JSON.parse(
          Buffer.concat([
            decipher.update(bytes.subarray(28)),
            decipher.final(),
          ]).toString('utf8'),
        ),
      );
    } catch {
      throw new ServiceUnavailableException(
        'O canal Meta armazenado não pôde ser recuperado.',
      );
    }
  }

  private cifrar(tipo: keyof typeof chaves, canal: CanalMeta) {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.chave(), iv);
    cipher.setAAD(Buffer.from(chaves[tipo]));
    const texto = Buffer.concat([
      cipher.update(JSON.stringify(canal), 'utf8'),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), texto]).toString('base64');
  }

  async salvarPendente(canal: CanalMeta) {
    await this.redis.client.set(
      chaves.pendente,
      this.cifrar('pendente', canal),
      'EX',
      86_400,
    );
  }

  async ativar(canal: CanalMeta) {
    const resultados = await this.redis.client
      .multi()
      .set(chaves.ativo, this.cifrar('ativo', canal))
      .del(chaves.pendente)
      .exec();
    if (!resultados || resultados.some(([erro]) => erro))
      throw new ServiceUnavailableException(
        'Não foi possível ativar o canal Meta.',
      );
  }

  async apagar() {
    await this.redis.client.del(chaves.pendente, chaves.ativo);
  }

  async credenciais() {
    const canal = await this.ler('ativo');
    return (
      canal ?? {
        phoneNumberId: this.env.get('WA_PHONE_NUMBER_ID'),
        token: this.env.get('WA_META_ACCESS_TOKEN'),
      }
    );
  }
}
