// QA da Parte 11 (fatia 1): variações adversas do CPF fictício 529.982.247-25 no mascaramento.
import { mascarar, mascararCpf } from './mascarar.js';

const D = '52998224725';
const vaza = (t: string) =>
  t.replace(/\D/g, '').includes(D) ||
  /529\D{0,3}982\D{0,3}247\D{0,3}25/.test(t);

describe('QA CPF: mascararCpf (barreira da OpenAI) com variações', () => {
  const cobertas = [
    '529.982.247-25',
    D,
    '529 982 247 25',
    '529-982-247-25',
    '529.982.247.25',
    '529.982247-25',
    'meu cpf é 529.982.247-25, ok',
    'cpf:52998224725.',
    'x\n529.982.247-25\ny',
    '529 982 247 25',
    'a'.repeat(3000) + ' 529.982.247-25 ' + 'b'.repeat(3000),
  ];
  it.each(cobertas)('cobre %#', (t) => {
    expect(vaza(mascararCpf(t))).toBe(false);
  });

  // Variações plausíveis de digitação. Cada falha aqui é achado do QA.
  const adversas = [
    '529.982.247 - 25',
    '529.982.247  25',
    '529 . 982 . 247 - 25',
    '529,982,247,25',
    '529/982/247/25',
    '529.982.247‑25', // hífen não separável
    '529.982.247–25', // en dash
    '5 2 9 9 8 2 2 4 7 2 5',
    '529.982.247-\n25',
    '529_982_247_25',
  ];
  // QA-CPF-01: corrigido, todas são mascaradas.
  for (const t of adversas)
    it(`adversa ${JSON.stringify(t)}`, () => {
      expect(vaza(mascararCpf(t))).toBe(false);
    });
});

describe('QA CPF: mascarar() completo', () => {
  it.each([
    '0052998224725',
    '529.982.247-52',
    'cpf 529.982.247-25 tel 65 99999-1234 prot MT-ABC-123',
  ])('mascarar %#', (t) => {
    expect(vaza(mascarar(t))).toBe(false);
  });
});
