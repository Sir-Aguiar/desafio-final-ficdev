import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import { ConversaService } from './conversa.service.js';

function montar() {
  const dados = new Map<string, string>();
  const redis = {
    client: {
      get: async (chave: string) => dados.get(chave) ?? null,
      set: async (chave: string, valor: string) => {
        dados.set(chave, valor);
        return 'OK';
      },
      eval: async (_: string, __: number, chave: string) => dados.delete(chave),
    },
  };
  const itens = {
    disponivel: vi.fn(async () => true),
    registrar: vi.fn(),
    consultar: vi.fn(),
  };
  const servico = new ConversaService(
    redis as unknown as RedisService,
    itens as unknown as ItemService,
  );
  const duvida = vi.fn(async () => 'resposta do acervo');
  let n = 0;
  const enviar = (texto: string, id = String(++n)) =>
    servico.responder('sessao', id, texto, duvida);
  const preencher = async () => {
    for (const texto of ['menu', '3', '1', '1', 'Cuiabá', 'relato'])
      await enviar(texto);
  };
  return { itens, duvida, enviar, preencher };
}

describe('ConversaService', () => {
  it('encaminha dúvida ao workflow', async () => {
    const { enviar, duvida } = montar();
    await expect(enviar('oi')).resolves.toBe('resposta do acervo');
    expect(duvida).toHaveBeenCalledOnce();
  });

  it('não oferece registro sem o schema pronto', async () => {
    const { enviar, itens } = montar();
    itens.disponivel.mockResolvedValue(false);
    await expect(enviar('menu')).resolves.toBe('resposta do acervo');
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
    itens.consultar.mockResolvedValue({ situacao: 'Aguardando análise' });
    await enviar('menu');
    await enviar('4');
    await expect(enviar('mt-abc')).resolves.toBe(
      'Situação: Aguardando análise.',
    );
    expect(itens.consultar).toHaveBeenCalledWith('MT-ABC', 'sessao');
  });
});
