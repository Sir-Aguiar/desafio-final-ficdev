import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import { ConversaService } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';
import type { AnexoService } from '../anexo/anexo.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { redisFalso } from '../../../test/redis-falso.js';

const CPF = '529.982.247-25';

function montar() {
  const redis = redisFalso();
  const anexos = {
    vincular: vi.fn(async () => 0),
    descartar: vi.fn(async () => 0),
  };
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(),
    consultar: vi.fn(),
    complementar: vi.fn(),
  };
  const titulares = {
    obterOuCriar: vi.fn(async () => ({
      ref: crypto.randomUUID(),
      mascara: '***.***.***-25',
    })),
  };
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
    anexos as unknown as AnexoService,
    undefined,
    titulares as unknown as TitularService,
  );
  const duvida = vi.fn(async () => 'resposta do acervo');
  // Sem n8n: vale o menu de contingência.
  const orquestrar = vi.fn<Orquestrar>(async () => {
    throw new Error('fora do ar');
  });
  let n = 0;
  const enviar = (texto: string, id = String(++n)) =>
    servico.responder('sessao', id, texto, duvida, orquestrar);
  const preencher = async () => {
    for (const texto of ['menu', '3', '1', '1', CPF, 'Cuiabá', 'relato'])
      await enviar(texto);
  };
  return {
    itens,
    titulares,
    anexos,
    servico,
    redis,
    duvida,
    orquestrar,
    enviar,
    preencher,
  };
}

describe('motor do áudio', () => {
  const guardar = (servico: string, conversa: object | null) => {
    const { redis, servico: svc } = montar();
    if (conversa)
      void redis.client.set(
        `chatbot:wa:conversa:${servico}`,
        JSON.stringify({ conversa: { atualizadoEm: Date.now(), ...conversa } }),
      );
    return svc;
  };
  it.each([
    ['sem conversa', null, 'LOCAL'],
    ['menu', { passo: 'menu' }, 'LOCAL'],
    ['protocolo', { passo: 'protocolo' }, 'LOCAL'],
    ['coleta de solicitação', { passo: 'nome', fluxo: 'solicitacao' }, 'LOCAL'],
    ['coleta de manifestação', { passo: 'telefone' }, 'LOCAL'],
    ['denúncia', { passo: 'texto', tipo: 'Denúncia' }, 'LOCAL'],
    ['dúvida', { passo: 'duvida' }, 'OPENAI'],
  ])('%s: %s', async (_nome, conversa, motor) => {
    const svc = guardar('s', conversa);
    await expect(svc.motorDeAudio('s')).resolves.toBe(motor);
  });
});

describe('ConversaService', () => {
  it('encaminha a dúvida quando o n8n pede e pergunta se há algo mais', async () => {
    const { enviar, duvida, orquestrar } = montar();
    orquestrar.mockResolvedValue({
      resposta: 'Posso ajudar em algo mais?',
      conversa: { passo: 'mais' },
      acao: 'duvida',
    });
    await expect(enviar('como funciona?')).resolves.toBe(
      'resposta do acervo\n\nPosso ajudar em algo mais?',
    );
    expect(duvida).toHaveBeenCalledOnce();
  });

  it('mostra o menu com o n8n fora do ar, sem chamar a dúvida', async () => {
    const { enviar, duvida } = montar();
    await expect(enviar('oi')).resolves.toContain('1. Tirar uma dúvida');
    await expect(enviar('1')).resolves.toContain('Não consigo responder');
    await expect(enviar('texto solto')).resolves.toContain('Não consigo');
    expect(duvida).not.toHaveBeenCalled();
  });

  it('não oferece registro sem o schema pronto', async () => {
    const { enviar, itens } = montar();
    itens.disponivel.mockResolvedValue(false);
    await expect(enviar('menu')).resolves.toContain('indisponível');
    expect(itens.registrar).not.toHaveBeenCalled();
  });

  it('orienta a urgência sem chamar o workflow, mesmo sem schema', async () => {
    const { enviar, itens, duvida } = montar();
    itens.disponivel.mockResolvedValue(false);
    await expect(enviar('é uma urgencia')).resolves.toContain('192');
    expect(duvida).not.toHaveBeenCalled();
  });

  it('não avança nem registra duas vezes na reentrega', async () => {
    const { enviar, preencher, itens } = montar();
    itens.registrar.mockResolvedValue('MT-ABC');
    await preencher();
    const primeira = await enviar('1', 'confirmacao');
    await expect(enviar('1', 'confirmacao')).resolves.toBe(primeira);
    expect(primeira).toContain('MT-ABC');
    expect(itens.registrar).toHaveBeenCalledOnce();
  });

  it('mantém os passos quando a gravação falha', async () => {
    const { enviar, preencher, itens } = montar();
    itens.registrar.mockRejectedValueOnce(new Error('banco'));
    itens.registrar.mockResolvedValue('MT-ABC');
    await preencher();
    await expect(enviar('1')).resolves.not.toContain('MT-');
    await expect(enviar('1')).resolves.toContain('MT-ABC');
    const [a, b] = itens.registrar.mock.calls;
    expect(b).toEqual(a);
  });

  it('não mostra texto de item não aprovado', async () => {
    const { enviar, itens } = montar();
    itens.consultar.mockResolvedValue({
      situacao: 'Em análise',
      pendencias: [],
      atualizadoEm: new Date(),
    });
    await enviar('menu');
    await enviar('4');
    await expect(enviar('mt-abc')).resolves.toContain('CPF do titular');
    expect(itens.consultar).not.toHaveBeenCalled();
    await expect(enviar('não tenho')).resolves.toContain(
      'Situação: Em análise.',
    );
    expect(itens.consultar).toHaveBeenCalledWith(
      'MT-ABC',
      'sessao',
      false,
      undefined,
    );
  });

  describe('web', () => {
    const web = (
      servico: ConversaService,
      texto: string,
      id: string,
      orquestrar: Orquestrar,
      duvida = vi.fn(async () => 'x'),
    ) =>
      servico.responder('web-1', id, texto, duvida, orquestrar, undefined, {
        web: true,
      });

    it('pergunta o telefone sem oferecer o número do WhatsApp', async () => {
      const { servico, orquestrar } = montar();
      orquestrar.mockResolvedValue({
        resposta: 'Posso usar o número [[telefone]] para contato? (sim ou não)',
        conversa: { passo: 'telefone' },
      });
      await expect(web(servico, 'Maria Teste', 'a', orquestrar)).resolves.toBe(
        'Qual telefone com DDD? Por exemplo: 65 99999-0000.',
      );
    });

    it('entrega somente a projeção aprovada e o andamento', async () => {
      const { servico, itens, orquestrar } = montar();
      itens.consultar.mockResolvedValue({
        situacao: 'Respondida',
        pendencias: [],
        atualizadoEm: new Date('2026-12-17T15:00:00Z'),
        minuta_resposta: 'Texto público',
        justificativa: 'Maria Teste',
      });
      const resposta = await servico.consultar('web-1', 'MT-ABC123', true);
      expect(itens.consultar).toHaveBeenCalledWith(
        'MT-ABC123',
        'web-1',
        true,
        undefined,
      );
      expect(resposta).toContain('Situação: Respondida.');
      expect(resposta).toContain('17/12/2026');
      expect(resposta).toContain('Texto público');
      expect(resposta).not.toContain('Maria');
      expect(orquestrar).not.toHaveBeenCalled();
    });

    it('intercepta complemento antes de chamar o n8n nos dois canais', async () => {
      const { itens, enviar, servico, orquestrar } = montar();
      itens.complementar.mockResolvedValue(true);
      const texto = 'complementar MT-ABC 3 Novo dado';
      expect(await enviar(texto)).toContain('Complemento recebido');
      expect(await web(servico, texto, 'web-id', orquestrar)).toContain(
        'Complemento recebido',
      );
      expect(itens.complementar).toHaveBeenCalledWith(
        'MT-ABC',
        'web-1',
        3,
        'Novo dado',
      );
      expect(orquestrar).not.toHaveBeenCalled();
    });

    it.each(['abc', 'MT-', 'MT-abc def', '<script>'])(
      'protocolo malformado (%s) e inexistente têm a mesma resposta',
      async (protocolo) => {
        const { servico, itens } = montar();
        itens.consultar.mockResolvedValue(null);
        const inexistente = await servico.consultar(
          'web-1',
          'MT-NAOEXISTE',
          true,
        );
        await expect(servico.consultar('web-1', protocolo, true)).resolves.toBe(
          inexistente,
        );
        expect(inexistente).toContain('Não encontrei um registro');
      },
    );

    it('apagar descarta coleta e anexos', async () => {
      const { servico, anexos, orquestrar } = montar();
      orquestrar.mockResolvedValue({
        resposta: 'Qual é o município?',
        conversa: { passo: 'municipio', fluxo: 'manifestacao' },
      });
      await web(servico, 'quero reclamar', 'a', orquestrar);
      await expect(servico.coletaAtiva('web-1')).resolves.toBe(true);
      await servico.apagar('web-1');
      await expect(servico.coletaAtiva('web-1')).resolves.toBe(false);
      expect(anexos.descartar).toHaveBeenCalledWith('web-1');
    });
  });

  describe('M-1: anexo e fim da coleta durante o download', () => {
    it('descarta o anexo se a coleta terminou sem registro', async () => {
      const { servico, anexos } = montar();
      await servico.conciliarAnexo('sessao', Date.now() - 1000);
      expect(anexos.descartar).toHaveBeenCalledWith('sessao');
      expect(anexos.vincular).not.toHaveBeenCalled();
    });

    it('liga o anexo ao item registrado depois do início do download', async () => {
      const { servico, redis, anexos } = montar();
      const inicio = Date.now() - 1000;
      await redis.client.set(
        'chatbot:wa:registrado:sessao',
        JSON.stringify({
          operacaoId: 'op-1',
          protocolo: 'MT-A',
          em: Date.now(),
        }),
      );
      await servico.conciliarAnexo('sessao', inicio);
      expect(anexos.vincular).toHaveBeenCalledWith('sessao', 'op-1');
      expect(anexos.descartar).not.toHaveBeenCalled();
    });

    it('não liga a um registro anterior ao download', async () => {
      const { servico, redis, anexos } = montar();
      await redis.client.set(
        'chatbot:wa:registrado:sessao',
        JSON.stringify({
          operacaoId: 'op-1',
          protocolo: 'MT-A',
          em: Date.now() - 60_000,
        }),
      );
      await servico.conciliarAnexo('sessao', Date.now() - 1000);
      expect(anexos.vincular).not.toHaveBeenCalled();
      expect(anexos.descartar).toHaveBeenCalledWith('sessao');
    });
  });
});
