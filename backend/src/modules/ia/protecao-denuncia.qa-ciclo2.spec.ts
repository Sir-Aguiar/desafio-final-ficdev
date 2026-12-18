import { describe, expect, it } from 'vitest';
import { consultaAdministrativa, pedidoDeDenuncia } from './protecao-denuncia.js';

describe('QA ciclo 2: pedidoDeDenuncia ancorado', () => {
  it.each([
    'quero fazer uma denúncia por favor',
    'Gostaria de denunciar.',
    'QUERO FAZER UMA DENÚNCIA!',
    'eu quero denunciar',
    'Quero registrar uma denuncia, aqui',
  ])('pedido puro: %s', (t) => expect(pedidoDeDenuncia(t)).toBe(true));

  it.each([
    'quero fazer uma denúncia contra o doutor João Silva',
    'quero denunciar o médico',
    'quero denunciar o doutor Joao',
    'gostaria de denunciar a enfermeira Maria',
    'quero fazer uma denúncia sobre o diretor',
    'quero fazer uma denúncia de propina',
    'quero fazer uma denúncia. O médico cobrou',
    'quero fazer uma denúncia, o médico cobrou dinheiro',
    'quero fazer uma denúncia por favor contra o posto',
    'quero denunciar por favor o médico João',
    'quero fazer uma denúncia do hospital regional',
    'quero fazer uma denúncia no posto de saúde do bairro',
    'quero fazer uma denúncia por favor aqui agora',
    'eu quero denunciar que o médico me xingou',
  ])('relato/alvo nao e pedido: %s', (t) => expect(pedidoDeDenuncia(t)).toBe(false));
});

describe('QA ciclo 2: consultaAdministrativa (2o passo OpenAI)', () => {
  it.each([
    'o médico me xingou na fila',
    'a médica bateu no meu filho',
    'o enfermeiro humilhou minha mãe no posto',
    'como funciona o encaminhamento, o médico cobrou dinheiro',
    'como retiro o medicamento. O médico me xingou',
    'qual o horário do posto, o diretor me ignorou',
    'como agendo uma consulta e o médico foi grosso',
    'como funciona o agendamento joão silva me tratou mal',
  ])('nao vai a OpenAI: %s', (t) => expect(consultaAdministrativa(t)).toBe(false));

  it.each([
    'como funciona o encaminhamento',
    'qual o horário de funcionamento da farmácia',
  ])('pergunta legitima vai: %s', (t) => expect(consultaAdministrativa(t)).toBe(true));
});
