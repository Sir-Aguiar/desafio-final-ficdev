import type { EnvService } from '../../config/env.service.js';
import { CifraCpf } from './cifra-cpf.js';
import {
  TitularRepository,
  type TitularCifrado,
} from './repositories/titular.repository.js';
import { TitularService } from './titular.service.js';

class RepoMemoria extends TitularRepository {
  linhas = new Map<string, TitularCifrado & { cpfHash: string }>();
  obterOuCriar = async (d: {
    cpfHash: string;
    cpfCifrado: Buffer;
    chaveVersao: number;
  }) => {
    const existente = [...this.linhas.values()].find(
      (l) => l.cpfHash === d.cpfHash,
    );
    if (existente) return { id: existente.id };
    const id = crypto.randomUUID();
    this.linhas.set(id, {
      id,
      cpfHash: d.cpfHash,
      cpfCifrado: d.cpfCifrado,
      chaveVersao: d.chaveVersao,
    });
    return { id };
  };
  buscarPorHash = async (h: string) =>
    [...this.linhas.values()].find((l) => l.cpfHash === h) ?? null;
  buscarPorId = async (id: string) => this.linhas.get(id) ?? null;
}

function montar() {
  const repo = new RepoMemoria();
  const env = {
    get: (k: string) => (k === 'CPF_CHAVE_VERSAO' ? 1 : undefined),
  };
  const servico = new TitularService(
    repo,
    new CifraCpf(env as unknown as EnvService),
  );
  return { repo, servico };
}

describe('TitularService', () => {
  it('o mesmo CPF, com e sem pontuação, dá um só titular', async () => {
    const { servico, repo } = montar();
    const a = await servico.obterOuCriar('529.982.247-25');
    const b = await servico.obterOuCriar('52998224725');
    const c = await servico.obterOuCriar(' 529 982 247 25 ');
    expect(a.ref).toBe(b.ref);
    expect(a.ref).toBe(c.ref);
    expect(repo.linhas.size).toBe(1);
  });

  it('devolve só referência e máscara; nada guarda o CPF em claro', async () => {
    const { servico, repo } = montar();
    const titular = await servico.obterOuCriar('529.982.247-25');
    expect(titular.mascara).toBe('***.***.***-25');
    const guardado = JSON.stringify([...repo.linhas.values()], (_, v) =>
      v instanceof Uint8Array ? Buffer.from(v).toString('latin1') : v,
    );
    expect(JSON.stringify(titular)).not.toContain('52998224725');
    expect(guardado).not.toContain('52998224725');
    expect(guardado).not.toContain('529.982.247-25');
  });

  it('CPF inválido é recusado e nada é gravado', async () => {
    const { servico, repo } = montar();
    await expect(servico.obterOuCriar('529.982.247-26')).rejects.toMatchObject({
      status: 422,
    });
    expect(repo.linhas.size).toBe(0);
  });

  it('busca por CPF não cria e a máscara sai do cifrado', async () => {
    const { servico } = montar();
    expect(await servico.buscarPorCpf('529.982.247-25')).toBeNull();
    const t = await servico.obterOuCriar('52998224725');
    expect(await servico.buscarPorCpf('529.982.247-25')).toEqual(t);
    expect(await servico.mascaraDe(t.ref)).toBe('***.***.***-25');
    expect(await servico.mascaraDe(crypto.randomUUID())).toBeNull();
    expect(await servico.buscarPorCpf('lixo')).toBeNull();
  });
});
