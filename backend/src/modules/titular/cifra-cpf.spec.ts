import { randomBytes } from 'node:crypto';
import type { EnvService } from '../../config/env.service.js';
import { CifraCpf, CHAVE_CPF_DE_TESTE } from './cifra-cpf.js';

const CPF = '52998224725';

function env(valores: Record<string, unknown>) {
  return {
    get: (k: string) => (k === 'CPF_CHAVE_VERSAO' ? 1 : valores[k]),
  } as unknown as EnvService;
}

const chaveA = randomBytes(32).toString('hex');
const chaveB = randomBytes(32).toString('hex');

describe('CifraCpf', () => {
  const cifra = new CifraCpf(
    env({ CPF_CHAVE: chaveA, CPF_HMAC_CHAVE: 'h'.repeat(40) }),
  );

  it('cifra e decifra o mesmo CPF', () => {
    const { cifrado, chaveVersao } = cifra.cifrar(CPF);
    expect(chaveVersao).toBe(1);
    expect(cifra.decifrar(cifrado, chaveVersao)).toBe(CPF);
  });

  it('o cifrado NÃO é determinístico, o hash É determinístico', () => {
    const a = cifra.cifrar(CPF).cifrado;
    const b = cifra.cifrar(CPF).cifrado;
    expect(a.equals(b)).toBe(false);
    expect(cifra.hash(CPF)).toBe(cifra.hash(CPF));
    expect(cifra.hash(CPF)).not.toBe(cifra.hash('11144477735'));
  });

  it('layout iv(12) + tag(16) + texto, e o CPF não aparece no cifrado nem no hash', () => {
    const { cifrado } = cifra.cifrar(CPF);
    expect(cifrado.length).toBe(12 + 16 + CPF.length);
    expect(cifrado.toString('latin1')).not.toContain(CPF);
    expect(cifrado.toString('hex')).not.toContain(CPF);
    expect(cifra.hash(CPF)).toMatch(/^[0-9a-f]{64}$/);
    expect(cifra.hash(CPF)).not.toContain(CPF);
  });

  it('detecta adulteração e chave errada', () => {
    const { cifrado } = cifra.cifrar(CPF);
    const adulterado = Buffer.from(cifrado);
    adulterado[adulterado.length - 1] ^= 1;
    expect(() => cifra.decifrar(adulterado, 1)).toThrow();
    const outra = new CifraCpf(
      env({ CPF_CHAVE: chaveB, CPF_HMAC_CHAVE: 'h'.repeat(40) }),
    );
    expect(() => outra.decifrar(cifrado, 1)).toThrow();
  });

  it('versão de chave sem chave configurada não decifra', () => {
    const { cifrado } = cifra.cifrar(CPF);
    expect(() => cifra.decifrar(cifrado, 2)).toThrow(/Versão/);
  });

  it('o hash depende da chave HMAC, distinta da chave de cifra', () => {
    const outro = new CifraCpf(
      env({ CPF_CHAVE: chaveA, CPF_HMAC_CHAVE: 'x'.repeat(40) }),
    );
    expect(outro.hash(CPF)).not.toBe(cifra.hash(CPF));
  });

  it('em teste, sem chaves, usa a chave fixa de teste', () => {
    const teste = new CifraCpf(env({ NODE_ENV: 'test' }));
    const { cifrado } = teste.cifrar(CPF);
    expect(
      new CifraCpf(
        env({ CPF_CHAVE: CHAVE_CPF_DE_TESTE, CPF_HMAC_CHAVE: undefined }),
      ).decifrar(cifrado, 1),
    ).toBe(CPF);
  });

  it('em produção, sem chave, derruba a criação com erro claro', () => {
    expect(() => new CifraCpf(env({ NODE_ENV: 'production' }))).toThrow(
      /CPF_CHAVE e CPF_HMAC_CHAVE/,
    );
    expect(
      () => new CifraCpf(env({ NODE_ENV: 'production', CPF_CHAVE: chaveA })),
    ).toThrow(/CPF_HMAC_CHAVE/);
  });
});
