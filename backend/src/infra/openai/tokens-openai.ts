export function tokensValidos(valor: unknown): number {
  return typeof valor === 'number' &&
    Number.isInteger(valor) &&
    valor >= 0 &&
    valor <= 2_147_483_647
    ? valor
    : 0;
}
