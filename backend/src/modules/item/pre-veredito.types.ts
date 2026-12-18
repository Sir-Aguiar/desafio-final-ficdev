import type { esferas, motivosIncompletos } from './dto/dicionario.js';

export type MotivoIncompleto = (typeof motivosIncompletos)[number];
export type Esfera = (typeof esferas)[number];
