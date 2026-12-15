import { createHmac, timingSafeEqual } from 'node:crypto';

export function assinaturaBiano(
  corpo: Buffer | string,
  timestamp: string,
  chave: string,
) {
  return createHmac('sha256', chave)
    .update(`${timestamp}.`)
    .update(corpo)
    .digest('hex');
}

export function iguais(a: string, b: string): boolean {
  const aa = Buffer.from(a);
  const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}

export function validarAssinatura(
  corpo: Buffer,
  timestamp: string,
  assinatura: string,
  chave: string,
  agora = Date.now(),
): boolean {
  return (
    /^\d{10}$/.test(timestamp) &&
    Math.abs(Math.floor(agora / 1000) - Number(timestamp)) <= 300 &&
    iguais(
      assinaturaBiano(corpo, timestamp, chave),
      assinatura.replace(/^sha256=/i, '').toLowerCase(),
    )
  );
}

export function uuidOpaco(
  chave: string,
  namespace: string,
  valor: string,
): string {
  const bytes = createHmac('sha256', chave)
    .update(`${namespace}:${valor}`)
    .digest()
    .subarray(0, 16);
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
