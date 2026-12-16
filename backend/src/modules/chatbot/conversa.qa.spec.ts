// Testes de QA. Os casos `it.fails` registram defeitos abertos (ver docs/qa.md):
// quando o defeito for corrigido, eles passam a falhar e devem virar `it`.
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import { avancar, avisoSomenteTexto, type Conversa } from './conversa.js';
import { ConversaService } from './conversa.service.js';

const noTexto: Conversa = {
  passo: 'texto',
  fluxo: 'manifestacao',
  tipo: 'Reclamação',
  municipio: 'Sinop',
  atualizadoEm: Date.now(),
};

describe('conversa (QA)', () => {
  it.each([
    'é urgente',
    'é uma emergência',
    'não consigo respirar',
    'estou com falta de ar',
    'ele desmaiou',
    'suicídio',
    'estou sendo agredida',
  ])('interrompe e descarta a coleta no termo "%s"', (termo) => {
    const passo = avancar(noTexto, `preciso: ${termo}`);
    expect(passo.conversa.passo).toBe('livre');
    expect(passo.conversa.texto).toBeUndefined();
    expect(passo).toMatchObject({ acao: 'responder' });
  });

  it('avisa sobre mídia repetindo a pergunta atual', () => {
    expect(avisoSomenteTexto(noTexto)).toContain('Escreva o relato');
  });

  it('conta caracteres, não unidades UTF-16, no limite de 500', () => {
    expect(avancar(noTexto, '😀'.repeat(500)).conversa.passo).toBe('resumo');
    expect(avancar(noTexto, '😀'.repeat(501)).conversa.passo).toBe('texto');
  });

  it('QA M-2: responde ao cidadão quando a consulta falha', async () => {
    const dados = new Map<string, string>();
    const redis = {
      client: {
        get: async (chave: string) => dados.get(chave) ?? null,
        set: async (chave: string, valor: string) => {
          dados.set(chave, valor);
          return 'OK';
        },
        eval: async (_: string, __: number, chave: string) =>
          dados.delete(chave),
      },
    };
    const itens = {
      disponivel: async () => true,
      consultar: async () => {
        throw new Error('banco');
      },
    };
    const servico = new ConversaService(
      redis as unknown as RedisService,
      itens as unknown as ItemService,
    );
    const duvida = async () => '';
    await servico.responder('s', '1', 'menu', duvida);
    await servico.responder('s', '2', '4', duvida);
    await expect(
      servico.responder('s', '3', 'MT-ABC', duvida),
    ).resolves.toEqual(expect.any(String));
  });

  it('QA N-1: falha ao checar o schema não envia o relato à dúvida', async () => {
    const dados = new Map<string, string>([
      ['chatbot:wa:conversa:s', JSON.stringify({ conversa: noTexto })],
    ]);
    const redis = {
      client: {
        get: async (chave: string) => dados.get(chave) ?? null,
        set: async (chave: string, valor: string) => {
          dados.set(chave, valor);
          return 'OK';
        },
        eval: async (_: string, __: number, chave: string) =>
          dados.delete(chave),
      },
    };
    // `disponivel` devolve falso também quando o banco está fora.
    const itens = { disponivel: async () => false };
    const servico = new ConversaService(
      redis as unknown as RedisService,
      itens as unknown as ItemService,
    );
    const duvida = vi.fn(async () => '');
    await servico.responder('s', '1', 'relato ficticio', duvida);
    expect(duvida).not.toHaveBeenCalled();
  });
});
