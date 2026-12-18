// Etapa do CPF por regra fixa (F-120, F-103 no backend, F-122, CA-CR-03, CA-CR-04).
import type { EnvService } from '../../config/env.service.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { redisFalso } from '../../../test/redis-falso.js';
import { RepoTrilhaMemoria } from '../../../test/repo-trilha-memoria.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { ItemService } from '../item/item.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { TrilhaService } from '../trilha/trilha.service.js';
import { avancar, seguirDepoisDoCpf, type Conversa } from './conversa.js';
import { ConversaService } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';

const CPF = '529.982.247-25';
const DIGITOS = '52998224725';
const TITULAR = {
  ref: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
  mascara: '***.***.***-25',
};
const semCpf = (texto: string) => !texto.replace(/\D/g, '').includes(DIGITOS);

function caminhar(...mensagens: string[]) {
  let conversa: Conversa | null = null;
  let ultima = avancar(null, 'menu');
  for (const m of mensagens) {
    ultima = avancar(conversa, m);
    // Como o ConversaService: a ação "cpf" vira titular e a conversa segue.
    if (ultima.acao === 'cpf') {
      const seguinte = seguirDepoisDoCpf(ultima.conversa, TITULAR);
      ultima = { acao: 'responder', ...seguinte };
    }
    conversa = ultima.conversa;
  }
  return ultima;
}

describe('etapa do CPF no estado da conversa', () => {
  it('solicitação pede o CPF logo depois do consentimento', () => {
    const passo = caminhar('menu', '2', '1', '1');
    expect(passo.conversa.passo).toBe('cpf');
    expect(passo.acao === 'responder' && passo.resposta).toContain('CPF');
    expect(passo.acao === 'responder' && passo.resposta).toContain(
      'prefiro não informar',
    );
  });

  it('manifestação pede o CPF depois do tipo, antes do município', () => {
    expect(caminhar('menu', '3', '1').conversa.passo).toBe('tipo');
    for (const tipo of ['1', '2', '3', '4'])
      expect(caminhar('menu', '3', '1', tipo).conversa.passo).toBe('cpf');
  });

  it('denúncia nunca pede CPF (CA-CR-04)', () => {
    const ciencia = caminhar('menu', '3', '1', '5');
    expect(ciencia.conversa.passo).toBe('ciencia');
    const municipio = caminhar('menu', '3', '1', '5', '1');
    expect(municipio.conversa.passo).toBe('municipio');
    expect(municipio.conversa.cpfStatus).toBeUndefined();
    // E, se cair na etapa por engano, sai sem ler o número.
    const defesa = avancar(
      {
        passo: 'cpf',
        fluxo: 'manifestacao',
        tipo: 'Denúncia',
        atualizadoEm: Date.now(),
      },
      CPF,
    );
    expect(defesa.acao).toBe('responder');
    expect(defesa.conversa.passo).toBe('municipio');
  });

  it.each([CPF, DIGITOS, '529 982 247 25'])(
    'CPF válido "%s" vira ação "cpf" e a conversa não guarda o número',
    (cpf) => {
      const passo = avancar(caminhar('menu', '2', '1', '1').conversa, cpf);
      expect(passo).toMatchObject({ acao: 'cpf', cpf: DIGITOS });
      expect(JSON.stringify(passo.conversa)).not.toContain(DIGITOS);
    },
  );

  it('CPF inválido repete; na 3ª oferece seguir sem CPF ou voltar ao menu', () => {
    const um = caminhar('menu', '2', '1', '1', '111.111.111-11');
    expect(um.conversa).toMatchObject({ passo: 'cpf', cpfTentativas: 1 });
    expect(um.acao === 'responder' && um.resposta).toContain(
      'Não consegui conferir',
    );
    const tres = caminhar('menu', '2', '1', '1', '1', '2', '3');
    expect(tres.conversa).toMatchObject({ passo: 'cpf', cpfTentativas: 3 });
    expect(tres.acao === 'responder' && tres.resposta).toContain(
      'Seguir sem CPF',
    );
    expect(tres.acao === 'responder' && tres.resposta).toContain(
      'Voltar ao menu',
    );
    // 1: segue sem CPF (recusa).  2: volta ao menu.
    expect(
      caminhar('menu', '2', '1', '1', '1', '2', '3', '1').conversa,
    ).toMatchObject({
      passo: 'menu',
      cpfStatus: 'RECUSADO',
    });
    expect(
      caminhar('menu', '2', '1', '1', '1', '2', '3', '2').conversa,
    ).toEqual(expect.objectContaining({ passo: 'menu' }));
    expect(
      caminhar('menu', '2', '1', '1', '1', '2', '3', '2').conversa.cpfStatus,
    ).toBeUndefined();
    // Depois de esgotar, um CPF válido não vale mais: só as opções.
    expect(
      caminhar('menu', '2', '1', '1', '1', '2', '3', CPF).conversa.passo,
    ).toBe('cpf');
  });

  it.each([
    'prefiro não informar',
    'Prefiro nao informar',
    'não quero informar',
    'recuso',
    'sem cpf',
  ])(
    '"%s" recusa: cpfStatus RECUSADO, só informativo, nada coletado',
    (frase) => {
      const passo = caminhar('menu', '2', '1', '1', frase);
      expect(passo.conversa).toMatchObject({
        passo: 'menu',
        cpfStatus: 'RECUSADO',
      });
      expect(passo.conversa.fluxo).toBeUndefined();
      expect(passo.acao === 'responder' && passo.resposta).toContain(
        'não registro',
      );
    },
  );

  it('a recusa de um fluxo não vale no seguinte', () => {
    const outro = caminhar('menu', '2', '1', '1', 'recuso', '3');
    expect(outro.conversa.cpfStatus).toBeUndefined();
    expect(outro.conversa.passo).toBe('ciencia');
  });

  it('CPF digitado fora da etapa vira [CPF] no estado', () => {
    const relato = caminhar(
      'menu',
      '3',
      '1',
      '1',
      CPF,
      'Cuiabá',
      `meu cpf ${CPF} e ${DIGITOS}`,
    );
    expect(relato.conversa.texto).toBe('meu cpf [CPF] e [CPF]');
    const municipio = caminhar('menu', '3', '1', '1', CPF, DIGITOS);
    expect(municipio.conversa.municipio).toBe('[CPF]');
    expect(JSON.stringify(relato.conversa)).not.toContain('52998224725');
  });

  it('"menu" e "cancelar" valem na etapa', () => {
    expect(caminhar('menu', '2', '1', '1', 'cancelar').conversa.passo).toBe(
      'menu',
    );
    expect(caminhar('menu', '2', '1', '1', 'menu').conversa.passo).toBe('cpf');
  });
});

function montar() {
  const redis = redisFalso();
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(async (_novo: Record<string, unknown>) => 'MT-ABC123'),
    consultar: vi.fn(),
    complementar: vi.fn(),
  };
  const titulares = { obterOuCriar: vi.fn(async () => TITULAR) };
  const repo = new RepoTrilhaMemoria();
  const env = { get: () => true } as unknown as EnvService;
  const trilha = new TrilhaService(repo, env);
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    {
      vincular: vi.fn(async () => 0),
      descartar: vi.fn(async () => 0),
      temEncaminhamentoDaColeta: vi.fn(async () => false),
      temEncaminhamentoDaOperacao: vi.fn(async () => false),
    } as unknown as AnexoService,
    trilha,
    titulares as unknown as TitularService,
  );
  const duvida = vi.fn(async () => 'resposta do acervo');
  const orquestrar = vi.fn<Orquestrar>(async () => {
    throw new Error('fora do ar');
  });
  const respostas: string[] = [];
  let n = 0;
  const enviar = async (texto: string | null) => {
    const resposta = await servico.responder(
      'sessao',
      `m${++n}`,
      texto,
      duvida,
      orquestrar,
      '5565999990000',
    );
    respostas.push(resposta);
    await trilha.drenar();
    return resposta;
  };
  const tudoQueFicou = () =>
    JSON.stringify({
      redis: [...redis.dados.entries()],
      trilha: repo.gravados,
      respostas,
      titulares: titulares.obterOuCriar.mock.results.map((r) => r.value),
    });
  return {
    servico,
    redis,
    itens,
    titulares,
    duvida,
    orquestrar,
    enviar,
    repo,
    respostas,
    tudoQueFicou,
  };
}

describe('ConversaService na etapa do CPF', () => {
  it('lê o CPF por regra: nada vai ao n8n, à dúvida (OpenAI) nem ao RAG (CA-CR-03)', async () => {
    const { enviar, orquestrar, duvida, titulares } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    const antes = orquestrar.mock.calls.length;
    const resposta = await enviar(CPF);
    expect(orquestrar.mock.calls.length).toBe(antes);
    expect(duvida).not.toHaveBeenCalled();
    expect(titulares.obterOuCriar).toHaveBeenCalledWith(DIGITOS);
    expect(resposta).toContain('***.***.***-25');
    expect(resposta).toContain('Qual é o tipo do pedido?');
    expect(semCpf(resposta)).toBe(true);
  });

  it('inválido e recusa também não passam por n8n nem OpenAI', async () => {
    const { enviar, orquestrar, duvida, titulares } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    const antes = orquestrar.mock.calls.length;
    await enviar('123.456.789-00');
    await enviar('prefiro não informar');
    expect(orquestrar.mock.calls.length).toBe(antes);
    expect(duvida).not.toHaveBeenCalled();
    expect(titulares.obterOuCriar).not.toHaveBeenCalled();
  });

  it('solicitação completa registra com titularRef e INFORMADO; o CPF não fica em lugar nenhum', async () => {
    const { enviar, itens, tudoQueFicou } = montar();
    for (const t of [
      'menu',
      '2',
      '1',
      '1',
      CPF,
      '1',
      'Sinop',
      'Exemplol',
      `motivo, meu cpf é ${CPF}`,
      'Maria Teste',
      '1',
      'pular',
    ])
      await enviar(t);
    await enviar('1');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        fluxo: 'solicitacao',
        identificado: true,
        titularRef: TITULAR.ref,
        cpfStatus: 'INFORMADO',
        relato: 'motivo, meu cpf é [CPF]',
      }),
    );
    expect(semCpf(tudoQueFicou())).toBe(true);
    expect(tudoQueFicou()).not.toContain(CPF);
  });

  it('manifestação identificada exige CPF: com ele registra', async () => {
    const { enviar, itens } = montar();
    for (const t of ['menu', '3', '1', '1', CPF, 'Cuiabá', 'Demora no posto'])
      await enviar(t);
    await enviar('1');
    expect(itens.registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        fluxo: 'manifestacao',
        identificado: true,
        titularRef: TITULAR.ref,
        cpfStatus: 'INFORMADO',
      }),
    );
  });

  it('recusa: nada é registrado e a conversa segue só informativa; trilha só guarda o fato', async () => {
    const { enviar, itens, redis, repo, tudoQueFicou } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    const resposta = await enviar('prefiro não informar');
    expect(resposta).toContain('Como posso ajudar?');
    expect(itens.registrar).not.toHaveBeenCalled();
    const estado = JSON.parse(
      redis.dados.get('chatbot:wa:conversa:sessao')!,
    ) as {
      conversa: Conversa;
    };
    expect(estado.conversa).toMatchObject({
      passo: 'menu',
      cpfStatus: 'RECUSADO',
    });
    expect(repo.gravados.some((p) => p.decisao === 'CPF_RECUSADO')).toBe(true);
    // Sem CPF não há como registrar, nem forçando a confirmação.
    await expect(
      Promise.resolve(montar().servico.registrarConfirmado('outra')),
    ).resolves.toBeUndefined();
    expect(semCpf(tudoQueFicou())).toBe(true);
  });

  it('trilha: "CPF informado" é só decisão, sem valor nem máscara', async () => {
    const { enviar, repo } = montar();
    for (const t of ['menu', '2', '1', '1', CPF]) await enviar(t);
    const informado = repo.gravados.find((p) => p.decisao === 'CPF_INFORMADO');
    expect(informado).toBeDefined();
    expect(JSON.stringify(repo.gravados)).not.toContain('***');
  });

  it('solicitação sem titular no estado não é registrada (nunca sem CPF)', async () => {
    const { servico, redis, itens } = montar();
    redis.dados.set(
      'chatbot:wa:conversa:s',
      JSON.stringify({
        conversa: {
          passo: 'resumo',
          fluxo: 'solicitacao',
          cenario: 'medicamento',
          tipo: 'Inicial',
          municipio: 'Sinop',
          texto: 'motivo',
          medicamento: 'Exemplol',
          nome: 'Maria',
          telefone: '65999990000',
          operacaoId: '11111111-1111-4111-8111-111111111111',
          atualizadoEm: Date.now(),
        },
        destino: '5565999990000',
      }),
    );
    await expect(servico.registrarConfirmado('s')).resolves.toBeUndefined();
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('denúncia registra sem titular e NAO_SE_APLICA, mesmo se o estado trouxer titular (RF-CR-07)', async () => {
    const { servico, redis, itens } = montar();
    redis.dados.set(
      'chatbot:wa:conversa:s',
      JSON.stringify({
        conversa: {
          passo: 'resumo',
          fluxo: 'manifestacao',
          tipo: 'Denúncia',
          municipio: 'Cuiabá',
          texto: 'relato',
          operacaoId: '22222222-2222-4222-8222-222222222222',
          titularRef: TITULAR.ref,
          cpfStatus: 'INFORMADO',
          atualizadoEm: Date.now(),
        },
      }),
    );
    await servico.registrarConfirmado('s');
    const novo = itens.registrar.mock.calls[0]![0] as Record<string, unknown>;
    expect(novo).toMatchObject({
      identificado: false,
      cpfStatus: 'NAO_SE_APLICA',
    });
    expect(novo).not.toHaveProperty('titularRef');
  });

  it('falha ao guardar o titular mantém a etapa e não vaza o CPF', async () => {
    const { enviar, titulares, redis, tudoQueFicou } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    titulares.obterOuCriar.mockRejectedValueOnce(new Error(`falha ${DIGITOS}`));
    const resposta = await enviar(CPF);
    expect(resposta).toContain('Não consegui guardar o CPF');
    const estado = JSON.parse(
      redis.dados.get('chatbot:wa:conversa:sessao')!,
    ) as {
      conversa: Conversa;
    };
    expect(estado.conversa.passo).toBe('cpf');
    expect(semCpf(tudoQueFicou())).toBe(true);
  });

  it('mídia na etapa avisa e repete a pergunta; reentrega não grava de novo', async () => {
    const { enviar, orquestrar, servico, titulares } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    const antes = orquestrar.mock.calls.length;
    expect(await enviar(null)).toContain('CPF');
    expect(orquestrar.mock.calls.length).toBe(antes);
    const primeira = await servico.responder(
      'sessao',
      'fixa',
      CPF,
      vi.fn(),
      orquestrar,
    );
    const repetida = await servico.responder(
      'sessao',
      'fixa',
      CPF,
      vi.fn(),
      orquestrar,
    );
    expect(repetida).toBe(primeira);
    expect(titulares.obterOuCriar).toHaveBeenCalledTimes(1);
  });

  it('o áudio na etapa do CPF fica no motor local (nunca OpenAI)', async () => {
    const { enviar, servico } = montar();
    for (const t of ['menu', '2', '1', '1']) await enviar(t);
    await expect(servico.motorDeAudio('sessao')).resolves.toBe('LOCAL');
  });

  it('CPF digitado antes da etapa (ex.: no menu) é mascarado antes de seguir ao n8n', async () => {
    const { enviar, orquestrar } = montar();
    orquestrar.mockResolvedValue({
      resposta: 'ok',
      conversa: { passo: 'menu' },
    });
    await enviar(`oi, meu cpf ${CPF}`);
    expect(semCpf(JSON.stringify(orquestrar.mock.calls))).toBe(true);
  });
});

describe('o backend garante a etapa do CPF sobre a conversa vinda do n8n', () => {
  const decisao = (conversa: Conversa) => ({
    resposta: 'Qual é o município?',
    conversa,
  });

  it('WF-06 que pula a etapa: solicitação volta para a pergunta do CPF', async () => {
    const { enviar, orquestrar, redis } = montar();
    orquestrar.mockResolvedValue(
      decisao({
        passo: 'tipo',
        fluxo: 'solicitacao',
        cenario: 'medicamento',
        atualizadoEm: 1,
      }),
    );
    const resposta = await enviar('1');
    expect(resposta).toContain('informe seu CPF');
    const salvo = JSON.parse(
      redis.dados.get('chatbot:wa:conversa:sessao')!,
    ) as {
      conversa: Conversa;
    };
    expect(salvo.conversa.passo).toBe('cpf');
  });

  it('manifestação identificada que chega ao município sem CPF também volta', async () => {
    const { enviar, orquestrar } = montar();
    orquestrar.mockResolvedValue(
      decisao({
        passo: 'municipio',
        fluxo: 'manifestacao',
        tipo: 'Reclamação',
        atualizadoEm: 1,
      }),
    );
    expect(await enviar('1')).toContain('informe seu CPF');
  });

  it('com CPF informado a conversa segue sem interferência', async () => {
    const { enviar, orquestrar } = montar();
    orquestrar.mockResolvedValue(
      decisao({
        passo: 'municipio',
        fluxo: 'manifestacao',
        tipo: 'Reclamação',
        titularRef: TITULAR.ref,
        cpfStatus: 'INFORMADO',
        atualizadoEm: 1,
      }),
    );
    expect(await enviar('1')).toBe('Qual é o município?');
  });

  it('denúncia nunca pede CPF e perde qualquer titular que o estado traga (RF-CR-07)', async () => {
    const { enviar, orquestrar, redis } = montar();
    orquestrar.mockResolvedValue(
      decisao({
        passo: 'municipio',
        fluxo: 'manifestacao',
        tipo: 'Denúncia',
        titularRef: TITULAR.ref,
        cpfMascara: TITULAR.mascara,
        cpfStatus: 'INFORMADO',
        atualizadoEm: 1,
      }),
    );
    expect(await enviar('1')).toBe('Qual é o município?');
    const salvo = JSON.parse(
      redis.dados.get('chatbot:wa:conversa:sessao')!,
    ) as {
      conversa: Conversa;
    };
    expect(salvo.conversa).not.toHaveProperty('titularRef');
    expect(salvo.conversa).not.toHaveProperty('cpfStatus');
  });
});
