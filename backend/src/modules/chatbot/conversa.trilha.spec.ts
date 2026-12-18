import type { EnvService } from '../../config/env.service.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { redisFalso } from '../../../test/redis-falso.js';
import { RepoTrilhaMemoria } from '../../../test/repo-trilha-memoria.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { ItemService } from '../item/item.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { TrilhaService } from '../trilha/trilha.service.js';
import { ConversaService } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';

const CPF = '529.982.247-25';

const NOMES_DOS_CIDADAOS = [
  'Maria Fictícia',
  '65999990000',
  'relato sigiloso do cidadão',
];

function montar({ trilha = true, repoFalha = false } = {}) {
  const redis = redisFalso();
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(async () => 'MT-ABC123'),
    consultar: vi.fn(async () => null),
    complementar: vi.fn(),
  };
  const repo = new RepoTrilhaMemoria();
  repo.falhar = repoFalha;
  const env = { get: () => trilha } as unknown as EnvService;
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    {
      vincular: vi.fn(async () => 0),
      descartar: vi.fn(async () => 0),
    } as unknown as AnexoService,
    trilha ? new TrilhaService(repo, env) : undefined,
    {
      obterOuCriar: vi.fn(async () => ({
        ref: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
        mascara: '***.***.***-25',
      })),
    } as unknown as TitularService,
  );
  const trilhaSvc = (servico as unknown as { trilha?: TrilhaService }).trilha;
  const duvida = vi.fn(async () => 'resposta do acervo');
  // Sem n8n: vale o menu de contingência.
  const orquestrar = vi.fn<Orquestrar>(async () => {
    throw new Error('fora do ar');
  });
  let n = 0;
  const enviar = async (texto: string, web = true) => {
    const resposta = await servico.responder(
      'sessao',
      `m${++n}`,
      texto,
      duvida,
      orquestrar,
      web ? undefined : '5565999990000',
      { web },
    );
    await trilhaSvc?.drenar();
    return resposta;
  };
  return { servico, repo, itens, duvida, orquestrar, enviar, trilhaSvc };
}

const nos = (repo: RepoTrilhaMemoria) => repo.gravados.map((p) => p.no);

describe('trilha da conversa (F-85)', () => {
  it('contingência: menu, manifestação e registro geram a sequência esperada', async () => {
    const { enviar, repo } = montar();
    for (const t of ['menu', '3', '1', '1', CPF, 'Cuiabá', 'relato qualquer'])
      await enviar(t);
    await enviar('1');
    // Sem n8n, cada turno falha na orquestração e cai na contingência.
    const turno = (passo: string, extra: string[] = []) => [
      'CS.MENSAGEM',
      'CS.ORQUESTRAR',
      'CS.CONTINGENCIA',
      ...extra,
      passo,
      'CS.RESPOSTA',
    ];
    expect(nos(repo)).toEqual([
      ...turno('CS.PASSO.MENU'),
      ...turno('CS.PASSO.CIENCIA'),
      ...turno('CS.PASSO.TIPO'),
      // Entra na etapa do CPF: sem nó CS.PASSO.CPF no catálogo, fica só a resposta.
      'CS.MENSAGEM',
      'CS.ORQUESTRAR',
      'CS.CONTINGENCIA',
      'CS.RESPOSTA',
      // Etapa do CPF: regra fixa, sem orquestração nem contingência.
      'CS.MENSAGEM',
      'CS.PASSO.MUNICIPIO',
      'CS.RESPOSTA',
      ...turno('CS.PASSO.TEXTO'),
      ...turno('CS.PASSO.RESUMO'),
      ...turno('CS.PASSO.MAIS', ['CS.REGISTRO']),
    ]);
    expect(repo.gravados.find((p) => p.no === 'CS.ORQUESTRAR')).toMatchObject({
      resultado: 'FALHOU',
      codigoErro: 'WORKFLOW_INDISPONIVEL',
    });
    // Um só atendimento, canal WEB, e o registro leva o protocolo.
    expect(new Set(repo.gravados.map((p) => p.atendimentoRef)).size).toBe(1);
    expect(new Set(repo.gravados.map((p) => p.canal))).toEqual(
      new Set(['WEB']),
    );
    const registro = repo.gravados.find((p) => p.no === 'CS.REGISTRO');
    expect(registro).toMatchObject({
      desfecho: 'REGISTRADO',
      protocolo: 'MT-ABC123',
    });
    expect(repo.gravados.find((p) => p.no === 'CS.PASSO.TIPO')).toMatchObject({
      passoAntes: 'ciencia',
      passoDepois: 'tipo',
      fluxo: 'MANIFESTACAO',
      macroetapa: 'COLETA_DADOS',
    });
  });

  it('solicitação pelo WhatsApp usa o canal WHATSAPP', async () => {
    const { enviar, repo } = montar();
    await enviar('menu', false);
    await enviar('2', false);
    expect(new Set(repo.gravados.map((p) => p.canal))).toEqual(
      new Set(['WHATSAPP']),
    );
    expect(nos(repo)).toContain('CS.PASSO.CENARIO');
    expect(repo.gravados.at(-2)).toMatchObject({ fluxo: 'SOLICITACAO' });
  });

  it('dúvida pelo n8n: orquestra, consulta o acervo e fecha com orientação', async () => {
    const { enviar, repo, orquestrar } = montar();
    orquestrar.mockResolvedValue({
      resposta: 'Posso ajudar em algo mais?',
      conversa: { passo: 'mais' },
      acao: 'duvida',
    });
    await enviar('como funciona?');
    expect(nos(repo)).toEqual([
      'CS.MENSAGEM',
      'CS.ORQUESTRAR',
      'CS.DUVIDA',
      'CS.PASSO.MAIS',
      'CS.RESPOSTA',
    ]);
    expect(repo.gravados[2]).toMatchObject({
      motor: 'OPENAI',
      fluxo: 'DUVIDA',
      desfecho: 'ORIENTADO',
      macroetapa: 'CONSULTA_ACERVO',
    });
    // O n8n recebe o ref do atendimento para a trilha dos nós.
    expect(orquestrar.mock.calls[0]![0].trilhaRef).toBe(
      repo.gravados[0]!.atendimentoRef,
    );
  });

  it('consulta de protocolo gera o passo de consulta com desfecho', async () => {
    const { enviar, repo } = montar();
    await enviar('consultar MT-ABC123');
    expect(nos(repo)).toContain('CS.CONSULTA_PROTOCOLO');
    expect(
      repo.gravados.find((p) => p.no === 'CS.CONSULTA_PROTOCOLO'),
    ).toMatchObject({
      fluxo: 'CONSULTA',
      desfecho: 'CONSULTADO',
    });
  });

  it('urgência: só mensagem e urgência, nenhum texto', async () => {
    const { enviar, repo } = montar();
    await enviar('é uma urgencia');
    expect(nos(repo).slice(0, 2)).toEqual(['CS.MENSAGEM', 'CS.URGENCIA']);
    expect(nos(repo)).not.toContain('CS.ORQUESTRAR');
    expect(repo.gravados[1]).toMatchObject({
      resultado: 'ENCAMINHADA',
      desfecho: 'URGENCIA',
    });
  });

  it('"Não concordo": só passos técnicos mínimos, sem dados coletados', async () => {
    const { enviar, repo } = montar();
    for (const t of ['menu', '3', '2']) await enviar(t);
    const recusa = repo.gravados.find((p) => p.decisao === 'RECUSAR_CIENCIA');
    expect(recusa).toMatchObject({
      desfecho: 'CANCELADO',
      passoAntes: 'ciencia',
      passoDepois: 'menu',
    });
  });

  it('cancelar na coleta encerra com desfecho CANCELADO', async () => {
    const { enviar, repo } = montar();
    for (const t of ['menu', '3', '1', 'cancelar']) await enviar(t);
    expect(repo.gravados.find((p) => p.decisao === 'CANCELAR')).toMatchObject({
      desfecho: 'CANCELADO',
    });
  });

  it('nenhum passo contém telefone, nome ou relato do cidadão', async () => {
    const { enviar, repo } = montar();
    await enviar('menu', false);
    await enviar('2', false);
    await enviar('1', false);
    await enviar('Maria Fictícia', false);
    await enviar('65999990000', false);
    await enviar('relato sigiloso do cidadão', false);
    const tudo = JSON.stringify(
      repo.gravados.map(({ chave: _c, atendimentoRef: _r, ...resto }) => resto),
    );
    for (const dado of NOMES_DOS_CIDADAOS) expect(tudo).not.toContain(dado);
    expect(tudo).not.toMatch(/\d{10,}/);
  });
});

describe('denúncia (F-82)', () => {
  it('denúncia pelo menu: nenhum passo do turno que vira denúncia; só a marca SIGILO', async () => {
    const { enviar, repo } = montar();
    for (const t of ['menu', '3', '1']) await enviar(t);
    const antes = repo.gravados.length;
    expect(antes).toBeGreaterThan(0);
    // Escolhe o tipo "Denúncia" (opção 5 de manifestação).
    await enviar('5');
    const ciencia = await enviar('1');
    expect(ciencia).toBeTruthy();
    // Passos anteriores permanecem, mas nada novo foi gravado e há a marca SIGILO.
    expect(repo.gravados).toHaveLength(antes);
    expect(repo.sigilos.size).toBe(1);
    expect([...repo.sigilos.keys()][0]).toBe(repo.gravados[0]!.atendimentoRef);
    await enviar('relato da denúncia com detalhes');
    expect(repo.gravados).toHaveLength(antes);
  });

  it('texto que parece denúncia desde o início: zero passos e marca SIGILO', async () => {
    const { enviar, repo } = montar();
    await enviar('quero fazer uma denúncia de corrupção');
    expect(repo.gravados).toHaveLength(0);
    expect(repo.sigilos.size).toBe(1);
  });
});

describe('a trilha nunca muda a resposta ao cidadão (F-85)', () => {
  const roteiro = [
    'menu',
    '3',
    '1',
    '1',
    'Cuiabá',
    'relato qualquer',
    '1',
    'menu',
    '4',
    'MT-ABC123',
  ];
  async function rodar(opcoes: Parameters<typeof montar>[0]) {
    const { enviar } = montar(opcoes);
    const respostas: string[] = [];
    for (const t of roteiro) respostas.push(await enviar(t));
    return respostas;
  }

  it('resposta idêntica com a trilha ligada, desligada e com o banco fora', async () => {
    const ligada = await rodar({ trilha: true });
    const desligada = await rodar({ trilha: false });
    const comFalha = await rodar({ trilha: true, repoFalha: true });
    expect(ligada).toEqual(desligada);
    expect(comFalha).toEqual(desligada);
  });
});
