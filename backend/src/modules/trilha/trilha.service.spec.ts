import type { EnvService } from '../../config/env.service.js';
import type { ListaReplayDto } from './dto/trilha.dto.js';
import {
  TrilhaRepository,
  type Cabecalho,
  type LinhaLista,
  type LinhaPasso,
  type ResultadoGravacao,
} from './repositories/trilha.repository.js';
import { TrilhaService } from './trilha.service.js';
import type { Canal, EstadoAtendimento, PassoEntrada, PassoValido } from './trilha.tipos.js';

const REF = '0b1f2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';

class RepoFalso extends TrilhaRepository {
  passosGravados: PassoValido[] = [];
  sigilos = new Set<string>();
  acessos: [string, string][] = [];
  falhar = false;
  estado: EstadoAtendimento | null = 'COM_TRILHA';
  linhasPasso: LinhaPasso[] = [];
  gravar(p: PassoValido): Promise<ResultadoGravacao> {
    if (this.falhar) return Promise.reject(new Error('banco fora'));
    if (this.sigilos.has(p.atendimentoRef)) return Promise.resolve('SIGILO');
    if (this.passosGravados.some((x) => x.chave === p.chave))
      return Promise.resolve('DUPLICADO');
    this.passosGravados.push(p);
    return Promise.resolve('GRAVADO');
  }
  marcarSigilo(ref: string, _canal: Canal) {
    if (this.falhar) return Promise.reject(new Error('banco fora'));
    this.sigilos.add(ref);
    return Promise.resolve();
  }
  listar(_f: ListaReplayDto): Promise<{ linhas: LinhaLista[]; total: number }> {
    return Promise.resolve({ linhas: [], total: 0 });
  }
  estadoDe() {
    return Promise.resolve(this.estado);
  }
  cabecalho(): Promise<Cabecalho | null> {
    return Promise.resolve({
      atendimentoRef: REF,
      canal: 'WEB',
      iniciadoEm: new Date(),
      ultimoEm: new Date(),
      fluxo: 'DUVIDA',
      desfecho: null,
      processoId: null,
      protocolo: null,
    });
  }
  passos() {
    return Promise.resolve(this.linhasPasso);
  }
  somas() {
    return Promise.resolve({
      porMacroetapa: [
        { macroetapa: 'ROTEAMENTO' as const, passos: 2, duracaoMs: 10, falhas: 1, novasTentativas: 0 },
      ],
      total: { tokensEntrada: 5, tokensSaida: 1, custoUsd: 0.1 },
      ultimaMacroetapa: 'ROTEAMENTO' as const,
    });
  }
  auditoriaDe() {
    return Promise.resolve({ eventos: 0, falhas: 0, revisaoHumana: 0 });
  }
  titulosDeDocumentos() {
    return Promise.resolve(new Map<string, string>());
  }
  registrarAcesso(usuario: string, ref: string) {
    this.acessos.push([usuario, ref]);
    return Promise.resolve();
  }
  apagarVencidos = vi.fn(async () => ({ passos: 3, atendimentos: 1, sigilos: 0 }));
}

const passo = (extra: Partial<PassoEntrada> = {}): PassoEntrada => ({
  chave: 'be.abcdef0123456789.0',
  atendimentoRef: REF,
  canal: 'WEB',
  origem: 'BACKEND',
  no: 'CS.PASSO.MENU',
  macroetapa: 'ROTEAMENTO',
  motor: 'REGRA',
  resultado: 'CONCLUIDA',
  versaoFluxo: '1',
  ...extra,
});

function montar(ativa = true) {
  const repo = new RepoFalso();
  const env = { get: () => ativa } as unknown as EnvService;
  return { repo, servico: new TrilhaService(repo, env) };
}

const linha = (extra: Partial<LinhaPasso>): LinhaPasso => ({
  sequencia: 1,
  ocorridoEm: new Date('2026-12-27T14:00:00Z'),
  no: 'CS.PASSO.MENU',
  macroetapa: 'ROTEAMENTO',
  origem: 'BACKEND',
  passoAntes: 'livre',
  passoDepois: 'menu',
  decisao: 'ABRIR_MENU',
  ferramenta: null,
  motor: 'REGRA',
  resultado: 'CONCLUIDA',
  duracaoMs: 1,
  tentativa: null,
  tentativaMaximo: null,
  codigoErro: null,
  fontes: [],
  referencias: [],
  versaoFluxo: '1',
  modelo: null,
  tokensEntrada: null,
  tokensSaida: null,
  custoUsd: null,
  ...extra,
});

describe('TrilhaService.registrarPasso (F-80, F-85)', () => {
  it('nunca lança erro nem espera o banco, mesmo com o banco fora', async () => {
    const { repo, servico } = montar();
    repo.falhar = true;
    expect(() => servico.registrarPasso(passo())).not.toThrow();
    expect(() => servico.marcarSigilo(REF, 'WEB')).not.toThrow();
    await expect(servico.drenar()).resolves.toBeUndefined();
  });

  it('passo inválido é recusado em silêncio, sem gravar', async () => {
    const { repo, servico } = montar();
    servico.registrarPasso(passo({ no: 'texto livre do cidadão' }));
    await servico.drenar();
    expect(repo.passosGravados).toHaveLength(0);
  });

  it('grava em ordem por atendimento', async () => {
    const { repo, servico } = montar();
    servico.registrarPasso(passo({ chave: 'be.00000000000000a.0' }));
    servico.registrarPasso(passo({ chave: 'be.00000000000000b.1' }));
    servico.registrarPasso(passo({ chave: 'be.00000000000000c.2' }));
    await servico.drenar();
    expect(repo.passosGravados.map((p) => p.chave)).toEqual([
      'be.00000000000000a.0',
      'be.00000000000000b.1',
      'be.00000000000000c.2',
    ]);
  });

  it('desligada: não grava', async () => {
    const { repo, servico } = montar(false);
    servico.registrarPasso(passo());
    await servico.drenar();
    expect(repo.passosGravados).toHaveLength(0);
    await expect(servico.gravar(passoSchemaOk())).resolves.toEqual({ status: 'DESLIGADA' });
  });
});

function passoSchemaOk(extra: Partial<PassoValido> = {}): PassoValido {
  return {
    ...passo(),
    duracaoMs: 0,
    fontes: [],
    referencias: [],
    ...extra,
  } as PassoValido;
}

describe('TrilhaService.gravar (F-81, F-82)', () => {
  it('reenvio com a mesma chave devolve sucesso sem nova linha', async () => {
    const { repo, servico } = montar();
    await expect(servico.gravar(passoSchemaOk())).resolves.toEqual({ status: 'GRAVADO' });
    await expect(servico.gravar(passoSchemaOk())).resolves.toEqual({ status: 'DUPLICADO' });
    expect(repo.passosGravados).toHaveLength(1);
  });

  it('denúncia: marca SIGILO e não grava; depois disso nada grava', async () => {
    const { repo, servico } = montar();
    await expect(servico.gravar(passoSchemaOk({ sigilo: true }))).resolves.toEqual({
      status: 'SIGILO',
    });
    expect(repo.passosGravados).toHaveLength(0);
    await expect(
      servico.gravar(passoSchemaOk({ chave: 'be.outra000000000.1' })),
    ).resolves.toEqual({ status: 'SIGILO' });
    expect(repo.passosGravados).toHaveLength(0);
  });
});

describe('TrilhaService.detalhe (F-89, F-90, F-88)', () => {
  const consulta = { de: 1, limite: 500 };

  it('id desconhecido: 404 genérico e nenhum acesso registrado', async () => {
    const { repo, servico } = montar();
    repo.estado = null;
    await expect(servico.detalhe(REF, consulta, 'u1')).rejects.toMatchObject({ status: 404 });
    expect(repo.acessos).toHaveLength(0);
  });

  it('SIGILO: só o aviso, sem passos, tempos ou contagem; o acesso é registrado', async () => {
    const { repo, servico } = montar();
    repo.estado = 'SIGILO';
    const r = await servico.detalhe(REF, consulta, 'u1');
    expect(r).toEqual({
      estado: 'SIGILO',
      atendimentoRef: REF,
      aviso: 'Sem trilha por sigilo.',
    });
    expect(repo.acessos).toEqual([['u1', REF]]);
  });

  it('SEM_TRILHA: 200 com aviso', async () => {
    const { repo, servico } = montar();
    repo.estado = 'SEM_TRILHA';
    const r = await servico.detalhe(REF, consulta, 'u1');
    expect(r.estado).toBe('SEM_TRILHA');
  });

  it('lacuna vira "passo não registrado" e nó fora da versão vira "nó removido"', async () => {
    const { repo, servico } = montar();
    repo.linhasPasso = [
      linha({ sequencia: 1 }),
      linha({ sequencia: 4, no: 'CS.PASSO.INEXISTENTE' }),
    ];
    const r = await servico.detalhe(REF, consulta, 'u1');
    if (r.estado !== 'COM_TRILHA') throw new Error('esperava trilha');
    expect(r.passos.map((p) => `${p.tipo}:${p.sequencia}`)).toEqual([
      'PASSO:1',
      'NAO_REGISTRADO:2',
      'NAO_REGISTRADO:3',
      'PASSO:4',
    ]);
    const ultimo = r.passos[3];
    expect(ultimo?.tipo === 'PASSO' && ultimo.noRemovido).toBe(true);
    const primeiro = r.passos[0];
    expect(primeiro?.tipo === 'PASSO' && primeiro.noRemovido).toBe(false);
    expect(r.desfecho).toBe('EM_ANDAMENTO');
  });

  it('resumo traz as 7 macroetapas em ordem, e os totais conferem', async () => {
    const { servico } = montar();
    const r = await servico.detalhe(REF, consulta, 'u1');
    if (r.estado !== 'COM_TRILHA') throw new Error('esperava trilha');
    expect(r.resumo.macroetapas.map((m) => m.macroetapa)).toEqual([
      'ENTRADA_CONSENTIMENTO',
      'ROTEAMENTO',
      'COLETA_DADOS',
      'CONSULTA_ACERVO',
      'RESPOSTA',
      'REGISTRO_PROTOCOLO',
      'REVISAO_HUMANA',
    ]);
    expect(r.resumo.macroetapas[1]).toMatchObject({ status: 'COM_FALHA', passos: 2, falhas: 1 });
    expect(r.resumo.macroetapas[0]?.status).toBe('NAO_PERCORRIDA');
    expect(r.resumo.totais).toMatchObject({
      passos: 2,
      duracaoMs: 10,
      falhas: 1,
      tokensEntrada: 5,
      tokensSaida: 1,
      custoUsd: 0.1,
    });
  });

  it('trecho de 500: devolve `proximo` quando há mais passos', async () => {
    const { repo, servico } = montar();
    repo.linhasPasso = [1, 2, 3].map((sequencia) => linha({ sequencia }));
    const r = await servico.detalhe(REF, { de: 1, limite: 2 }, 'u1');
    if (r.estado !== 'COM_TRILHA') throw new Error('esperava trilha');
    expect(r.passos).toHaveLength(2);
    expect(r.proximo).toBe(3);
  });
});

describe('TrilhaService: catálogo, lista e retenção', () => {
  it('catálogo de versão desconhecida: 404', () => {
    const { servico } = montar();
    expect(() => servico.catalogo('99')).toThrowError('Versão do fluxo não encontrada.');
    expect(servico.catalogo().nos.length).toBeGreaterThan(10);
  });

  it('período invertido: 400', async () => {
    const { servico } = montar();
    await expect(
      servico.listar({ page: 1, limit: 50, inicio: '2026-12-02', fim: '2026-12-01' }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('retenção usa corte de 12 meses e devolve só contagens', async () => {
    const { repo, servico } = montar();
    const r = await servico.executarRetencao(new Date('2026-12-27T12:00:00Z'));
    expect(r).toEqual({ passos: 3, atendimentos: 1, sigilos: 0 });
    const [corte, lote] = repo.apagarVencidos.mock.calls[0] as unknown as [Date, number];
    expect(corte.toISOString().slice(0, 10)).toBe('2025-12-27');
    expect(lote).toBe(1000);
  });

  it('retenção que falha não derruba nada', async () => {
    const { repo, servico } = montar();
    repo.apagarVencidos.mockRejectedValue(new Error('x'));
    await expect(servico.executarRetencao()).resolves.toBeNull();
  });
});
