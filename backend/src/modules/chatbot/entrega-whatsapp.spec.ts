import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { redisFalso } from '../../../test/redis-falso.js';
import {
  GUARDA_JANELA_SEGUNDOS,
  JANELA_MS,
  MAX_TENTATIVAS,
  chaveDaJanela,
  janelaAberta,
  lerContato,
  mensagemDeEntrega,
  podeTentarDeNovo,
} from './entrega-whatsapp.js';
import { InatividadeService } from './inatividade.service.js';
import type { ChatbotRepository } from './repositories/chatbot.repository.js';

describe('regras do aviso', () => {
  it('a janela fecha em 24 h', () => {
    const contato = { de: '5565999990000', em: 1_000 };
    expect(janelaAberta(contato, 1_000 + JANELA_MS - 1)).toBe(true);
    expect(janelaAberta(contato, 1_000 + JANELA_MS)).toBe(false);
  });

  it('lê só contato válido', () => {
    expect(lerContato(null)).toBeNull();
    expect(lerContato('{')).toBeNull();
    expect(lerContato('{"de":1,"em":2}')).toBeNull();
    expect(lerContato('{"de":"55","em":2}')).toEqual({ de: '55', em: 2 });
    expect(GUARDA_JANELA_SEGUNDOS).toBeGreaterThan(JANELA_MS / 1000);
  });

  it('mensagem traz só o protocolo e como consultar', () => {
    const m = mensagemDeEntrega('MT-2026-000123');
    expect(m).toContain('MT-2026-000123');
    expect(m).toContain('Consultar um protocolo');
    expect(m).not.toMatch(/aprovad|resposta|deferid|indeferid/i);
  });

  it('espera cresce a cada tentativa', () => {
    const atualizadaEm = new Date(0);
    expect(podeTentarDeNovo({ tentativas: 0, atualizadaEm }, 0)).toBe(true);
    expect(podeTentarDeNovo({ tentativas: 1, atualizadaEm }, 60_000)).toBe(
      false,
    );
    expect(podeTentarDeNovo({ tentativas: 2, atualizadaEm }, 3 * 60_000)).toBe(
      false,
    );
    expect(podeTentarDeNovo({ tentativas: 2, atualizadaEm }, 4 * 60_000)).toBe(
      true,
    );
  });
});

type Linha = {
  id: string;
  estado: string;
  tentativas: number;
  codigoErro?: string;
};

function montar(
  contato: { de: string; em: number } | null,
  agora: number,
  extra: { sigiloso?: boolean; manifestacao?: boolean } = {},
) {
  const redis = redisFalso();
  if (contato)
    void redis.client.set(chaveDaJanela('sessao-1'), JSON.stringify(contato));
  const linhas = new Map<string, Linha>();
  const repo = {
    listarEntregasPendentes: async () =>
      linhas.get('e1')?.estado && linhas.get('e1')?.estado !== 'PENDENTE'
        ? []
        : [
            {
              processoId: 'p1',
              versao: 1,
              evento: 'PUBLICADA',
              manifestacao: extra.manifestacao ?? false,
              sigiloso: extra.sigiloso ?? false,
              protocolo: 'MT-1',
              sessaoRef: 'sessao-1',
              entrega: linhas.has('e1')
                ? { ...linhas.get('e1')!, atualizadaEm: new Date(0) }
                : null,
            },
          ],
    reservarEntrega: async () => {
      linhas.set(
        'e1',
        linhas.get('e1') ?? { id: 'e1', estado: 'PENDENTE', tentativas: 0 },
      );
      return { ...linhas.get('e1')!, atualizadaEm: new Date(0) };
    },
    iniciarTentativa: async (_: string, antes: number) => {
      const l = linhas.get('e1')!;
      if (l.tentativas !== antes) return false;
      l.tentativas++;
      return true;
    },
    falharTentativa: async (_: string, c: string) => {
      linhas.get('e1')!.codigoErro = c;
    },
    concluirEntrega: async (_: string, estado: string, c?: string) => {
      Object.assign(linhas.get('e1')!, { estado, codigoErro: c });
    },
  } as unknown as ChatbotRepository;
  const env = { get: (k: string) => (k === 'WA_GRAPH_VERSION' ? 'v21.0' : '') };
  const canal = {
    credenciais: async () => ({ phoneNumberId: '123456', token: 't' }),
  };
  const servico = new InatividadeService(
    env as never,
    {} as never,
    canal as never,
    redis as never,
    repo,
  );
  return { servico, linhas, agora };
}

describe('entrega do aviso pelo WhatsApp', () => {
  const fetchFalso = vi.fn();
  beforeEach(() => vi.stubGlobal('fetch', fetchFalso));
  afterEach(() => {
    fetchFalso.mockReset();
    vi.unstubAllGlobals();
  });
  const agora = 10 * JANELA_MS;

  it('envia uma vez dentro da janela e não repete', async () => {
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    const { servico, linhas } = montar(
      { de: '5565999990000', em: agora - 1000 },
      agora,
    );
    await servico.entregarRespostas(agora);
    await servico.entregarRespostas(agora + 1);
    expect(fetchFalso).toHaveBeenCalledTimes(1);
    const corpo = JSON.parse(fetchFalso.mock.calls[0]![1].body as string);
    expect(corpo.to).toBe('5565999990000');
    expect(corpo.text.body).toContain('MT-1');
    expect(linhas.get('e1')?.estado).toBe('ENVIADA');
  });

  it('fora da janela não envia e registra', async () => {
    const { servico, linhas } = montar(
      { de: '55', em: agora - JANELA_MS - 1 },
      agora,
    );
    await servico.entregarRespostas(agora);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(linhas.get('e1')?.estado).toBe('FORA_DA_JANELA');
  });

  it('sem contato no WhatsApp registra sem canal', async () => {
    const { servico, linhas } = montar(null, agora);
    await servico.entregarRespostas(agora);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(linhas.get('e1')?.estado).toBe('SEM_CANAL');
  });

  it('falha registra o erro e para no limite de tentativas', async () => {
    fetchFalso.mockResolvedValue({ ok: false, status: 500 });
    const { servico, linhas } = montar({ de: '55', em: agora - 1 }, agora);
    let t = agora;
    for (let i = 0; i < MAX_TENTATIVAS + 2; i++) {
      await servico.entregarRespostas(t);
      t += 60 * 60_000;
    }
    expect(fetchFalso).toHaveBeenCalledTimes(MAX_TENTATIVAS);
    expect(linhas.get('e1')).toMatchObject({
      estado: 'FALHOU',
      codigoErro: 'HTTP_500',
    });
  });

  it('erro de rede não vaza detalhe e não lança', async () => {
    fetchFalso.mockRejectedValue(new Error('connect 5565999990000'));
    const { servico, linhas } = montar(
      { de: '5565999990000', em: agora - 1 },
      agora,
    );
    await expect(servico.entregarRespostas(agora)).resolves.toBeUndefined();
    expect(linhas.get('e1')?.codigoErro).toBe('REDE');
  });

  it('manifestação usa o texto próprio, sem situação nem conteúdo', async () => {
    fetchFalso.mockResolvedValue({ ok: true, status: 200 });
    const { servico } = montar({ de: '55', em: agora - 1 }, agora, {
      manifestacao: true,
    });
    await servico.entregarRespostas(agora);
    const corpo = JSON.parse(fetchFalso.mock.calls[0]![1].body as string);
    expect(corpo.text.body).toContain('sua manifestação, protocolo MT-1');
  });

  it('denúncia e sigilo nunca recebem aviso, mesmo na janela', async () => {
    const { servico, linhas } = montar({ de: '55', em: agora - 1 }, agora, {
      manifestacao: true,
      sigiloso: true,
    });
    await servico.entregarRespostas(agora);
    expect(fetchFalso).not.toHaveBeenCalled();
    expect(linhas.get('e1')).toMatchObject({
      estado: 'SEM_CANAL',
      codigoErro: 'SIGILO',
    });
  });
});
