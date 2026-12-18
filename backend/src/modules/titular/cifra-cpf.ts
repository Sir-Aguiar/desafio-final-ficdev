import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { EnvService } from '../../config/env.service.js';

const TAMANHO_IV = 12;
const TAMANHO_TAG = 16;

/**
 * Chaves FIXAS, só para teste e desenvolvimento local. Em produção a ausência
 * de CPF_CHAVE ou CPF_HMAC_CHAVE derruba o boot (env.schema.ts e o construtor).
 */
export const CHAVE_CPF_DE_TESTE =
  '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
export const CHAVE_HMAC_CPF_DE_TESTE =
  'chave-hmac-de-teste-nao-usar-em-producao-0123456789';

export type CpfCifrado = { cifrado: Buffer; chaveVersao: number };

/**
 * AES-256-GCM para guardar o CPF e HMAC-SHA-256 (com chave distinta) para
 * achá-lo. Layout do cifrado: iv (12) + tag (16) + texto cifrado.
 */
@Injectable()
export class CifraCpf {
  private readonly chave: Buffer;
  private readonly chaveHmac: Buffer;
  readonly versao: number;

  constructor(@Inject(EnvService) env: EnvService) {
    const producao = env.get('NODE_ENV') === 'production';
    const chave = env.get('CPF_CHAVE');
    const hmac = env.get('CPF_HMAC_CHAVE');
    if (producao && (!chave || !hmac))
      throw new Error('Informe CPF_CHAVE e CPF_HMAC_CHAVE em produção.');
    this.chave = Buffer.from(chave ?? CHAVE_CPF_DE_TESTE, 'hex');
    this.chaveHmac = Buffer.from(hmac ?? CHAVE_HMAC_CPF_DE_TESTE, 'utf8');
    this.versao = env.get('CPF_CHAVE_VERSAO');
  }

  /** Não determinístico: cada chamada usa um iv novo. */
  cifrar(cpf: string): CpfCifrado {
    const iv = randomBytes(TAMANHO_IV);
    const cifra = createCipheriv('aes-256-gcm', this.chave, iv);
    const texto = Buffer.concat([cifra.update(cpf, 'utf8'), cifra.final()]);
    return {
      cifrado: Buffer.concat([iv, cifra.getAuthTag(), texto]),
      chaveVersao: this.versao,
    };
  }

  decifrar(cifrado: Uint8Array, chaveVersao: number): string {
    if (chaveVersao !== this.versao)
      throw new Error('Versão de chave de CPF sem chave configurada.');
    const dados = Buffer.from(cifrado);
    const decifra = createDecipheriv(
      'aes-256-gcm',
      this.chave,
      dados.subarray(0, TAMANHO_IV),
    );
    decifra.setAuthTag(dados.subarray(TAMANHO_IV, TAMANHO_IV + TAMANHO_TAG));
    return Buffer.concat([
      decifra.update(dados.subarray(TAMANHO_IV + TAMANHO_TAG)),
      decifra.final(),
    ]).toString('utf8');
  }

  /** Determinístico: o mesmo CPF dá sempre o mesmo hash. Hexadecimal minúsculo, 64 caracteres. */
  hash(cpf: string): string {
    return createHmac('sha256', this.chaveHmac).update(cpf).digest('hex');
  }
}
