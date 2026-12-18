import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import { redisFalso } from '../../../test/redis-falso.js';
import { enviarMinuta, type Minuta } from './minuta.js';
import { ConversaService } from './conversa.service.js';

const dados: Minuta = {
  protocolo: 'MT-2026-000001',
  cenario: 'Exame',
  rotulo_indicacao: 'Tem pedido médico',
  indicacao: 'Sim',
  municipio: 'Sinop',
  rotulo_detalhe: 'Exame',
  detalhe: 'Ressonância',
  motivo: 'Dor no joelho',
  nome: 'Pessoa Fictícia',
  telefone: '65999990000',
};
const gerador = { url: 'http://python', token: 't'.repeat(32) };
const canal = { versao: 'v1.0', phoneId: '12345', token: 'meta' };

const conversa = {
  fluxo: 'solicitacao',
  cenario: 'exame',
  tipo: 'Sim',
  municipio: 'Sinop',
  texto: 'Dor no joelho',
  medicamento: 'Ressonância',
  nome: 'Pessoa Fictícia',
  telefone: '65999990000',
  operacaoId: '11111111-1111-4111-8111-111111111111',
  titularRef: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
  cpfStatus: 'INFORMADO',
};

function servico() {
  const redis = redisFalso();
  const service = new ConversaService(
    redis as unknown as RedisService,
    {
      registrar: async () => 'MT-2026-000001',
    } as unknown as ItemService,
  );
  const guardar = (valor: object) =>
    redis.dados.set(
      'chatbot:wa:conversa:s',
      JSON.stringify({ conversa: valor }),
    );
  return { service, guardar };
}

describe('minuta em PDF', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('fica pendente uma vez, mesmo com a confirmação repetida', async () => {
    const { service, guardar } = servico();
    guardar({ passo: 'resumo', ...conversa });

    await service.registrarConfirmado('s');
    expect(await service.retirarMinuta('s')).toEqual({
      ...dados,
      rotulo_indicacao: 'Tem pedido médico; documento de apoio',
      indicacao: 'Sim; pendente',
    });

    await service.registrarConfirmado('s');
    expect(await service.retirarMinuta('s')).toBeNull();
  });

  it('não existe para manifestação', async () => {
    const { service, guardar } = servico();
    guardar({
      passo: 'resumo',
      ...conversa,
      fluxo: 'manifestacao',
      tipo: 'Reclamação',
    });

    await service.registrarConfirmado('s');

    expect(await service.retirarMinuta('s')).toBeNull();
  });

  it('gera, sobe a mídia e envia o documento', async () => {
    const chamadas = vi.fn(async (...[url]: [string, RequestInit]) =>
      url.endsWith('/media')
        ? Response.json({ id: 'midia-1' })
        : new Response('%PDF'),
    );
    vi.stubGlobal('fetch', chamadas);

    await enviarMinuta(gerador, canal, '5565999990000', dados);

    expect(chamadas.mock.calls.map(([url]) => url)).toEqual([
      'http://python/minuta',
      'https://graph.facebook.com/v1.0/12345/media',
      'https://graph.facebook.com/v1.0/12345/messages',
    ]);
    expect(JSON.parse(chamadas.mock.calls[2]![1].body as string)).toMatchObject(
      {
        type: 'document',
        document: { id: 'midia-1', filename: 'minuta-MT-2026-000001.pdf' },
      },
    );
  });

  it('falha sem enviar quando o PDF não é gerado', async () => {
    const chamadas = vi.fn(async () => new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', chamadas);

    await expect(
      enviarMinuta(gerador, canal, '5565999990000', dados),
    ).rejects.toThrow('PDF não gerado.');
    expect(chamadas).toHaveBeenCalledTimes(1);
  });
});
