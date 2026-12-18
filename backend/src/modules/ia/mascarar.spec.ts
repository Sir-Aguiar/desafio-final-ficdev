import { mascarar, mascararCpf } from './mascarar.js';

const VARIACOES = [
  '123.456.789-09',
  '12345678909',
  '123 456 789 09',
  '123-456-789-09',
  '123.456.789 09',
  '123.45678909',
];

describe('mascararCpf (F-118, CA-CR-01)', () => {
  it.each(VARIACOES)('troca "%s" por [CPF] no meio do texto', (cpf) => {
    const saida = mascararCpf(`Meu CPF é ${cpf}, obrigado`);
    expect(saida).toBe('Meu CPF é [CPF], obrigado');
    expect(saida).not.toMatch(/\d{3}/);
  });

  it.each(VARIACOES)('mascarar() também cobre "%s"', (cpf) => {
    const saida = mascarar(`medicamento para ${cpf} urgente`);
    expect(saida).not.toMatch(/\d/);
  });

  it('troca vários CPFs e quebra de linha entre os grupos', () => {
    expect(mascararCpf('a 529.982.247-25 e 111.444.777-35.')).toBe(
      'a [CPF] e [CPF].',
    );
    expect(mascararCpf('529 982\n247 25')).toBe('[CPF]');
  });

  it('não troca o que não passa nos dígitos verificadores', () => {
    expect(mascararCpf('123.456.789-00')).toBe('123.456.789-00');
    expect(mascararCpf('00000000000')).toBe('00000000000');
    // Mesmo assim a regra de números longos o remove antes da OpenAI.
    expect(mascarar('123.456.789-00')).toBe('');
  });

  it('não troca pedaço de número maior (protocolo, telefone com DDI)', () => {
    expect(mascararCpf('5512345678909')).toBe('5512345678909');
    expect(mascararCpf('protocolo 20261234')).toBe('protocolo 20261234');
    expect(mascararCpf('1234567890912')).toBe('1234567890912');
  });

  it('mantém as regras antigas: e-mail, protocolo e números de 7 dígitos ou mais', () => {
    expect(
      mascarar('fale com a@b.com no MT-2026-000001 ou 65 99999-0000'),
    ).toMatch(/^fale com\s+no\s+ou$/);
    expect(mascarar('tenho 123456 reais')).toBe('tenho 123456 reais');
  });
});
