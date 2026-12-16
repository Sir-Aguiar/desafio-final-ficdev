import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export function gerarHash(senha: string): string {
  const sal = randomBytes(16);
  return `scrypt$${sal.toString('hex')}$${scryptSync(senha, sal, 32).toString('hex')}`;
}

export function conferirSenha(senha: string, hash: string): boolean {
  const [algoritmo, sal, esperado] = hash.split('$');
  if (algoritmo !== 'scrypt' || !sal || !esperado) return false;
  const obtido = scryptSync(senha, Buffer.from(sal, 'hex'), 32);
  const bytes = Buffer.from(esperado, 'hex');
  return bytes.length === obtido.length && timingSafeEqual(bytes, obtido);
}
