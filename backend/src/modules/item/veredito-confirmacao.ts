import type { Veredito } from './item.js';

/** Frases já normalizadas (sem acento, minúsculas, espaços simples). */
export const frasesDeConfirmacao: Record<Veredito, string> = {
  VIAVEL: 'confirmo aptidao',
  NAO_VIAVEL: 'confirmo inaptidao',
};

/** Mesma regra da tela: ignora caixa, acentos e espaços repetidos ou nas pontas. */
export function normalizarFrase(frase: string): string {
  return frase
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function fraseConfere(veredito: Veredito, frase: string): boolean {
  return normalizarFrase(frase) === frasesDeConfirmacao[veredito];
}
