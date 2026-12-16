import { lerEntrada } from './entrada-gestor.js';

const linhas = (senha: string) => `A@B.co\nAna\n${senha}\n`;

describe('entrada do criar-gestor', () => {
  it('normaliza o e-mail e preserva a senha', () => {
    expect(lerEntrada(linhas('senha com espaço $!'))).toEqual({
      email: 'a@b.co',
      nome: 'Ana',
      senha: 'senha com espaço $!',
    });
  });

  it.each(['curtinha', ' espaco-na-ponta-1', 'é'.repeat(37), 'duas\nlinhas'])(
    'recusa sem repetir o valor: %j',
    (senha) => {
      expect(() => lerEntrada(linhas(senha))).toThrow();
      try {
        lerEntrada(linhas(senha));
      } catch (erro) {
        expect((erro as Error).message).not.toContain(senha);
      }
    },
  );
});
