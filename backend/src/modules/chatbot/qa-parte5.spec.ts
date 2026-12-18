// QA Parte 5: verificações extras.
import { readFileSync } from 'node:fs';
import { redisFalso } from '../../../test/redis-falso.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import type { ItemService } from '../item/item.service.js';
import {
  cenarios,
  tiposDeManifestacao,
  tiposDeSolicitacao,
} from '../item/item.js';
import { ConversaService } from './conversa.service.js';
import type { Orquestrar } from './orquestracao.js';

type No = { name: string; parameters: { jsCode?: string } };
const wf = JSON.parse(
  readFileSync(
    new URL('../../../../n8n/workflows/WF-06.json', import.meta.url),
    'utf8',
  ),
) as { nodes: No[] };

function regras(passo: string, texto: string) {
  const codigo = wf.nodes.find((n) => n.name === 'Aplicar regras')!.parameters
    .jsCode!;
  // oxlint-disable-next-line typescript/no-implied-eval
  const rodar = new Function('$input', '$', codigo) as (
    i: { first: () => { json: unknown } },
    d: unknown,
  ) => [{ json: Record<string, unknown> }];
  const corpo = {
    sessao: 'a',
    texto,
    conversa: { passo },
    novo_id: 'x',
    tipos: {
      solicitacao: tiposDeSolicitacao,
      manifestacao: tiposDeManifestacao,
    },
    cenarios,
    canal: 'WEB',
    limite_texto: 500,
    registro_disponivel: true,
  };
  return rodar({ first: () => ({ json: { body: corpo } }) }, undefined)[0].json;
}

describe('QA Parte 5: denúncia e OpenAI (WF-06)', () => {
  it('denúncia fora da lista antiga não vai à ferramenta classificar', () => {
    const saida = regras(
      'assunto',
      'o diretor do posto cobra dinheiro por fora',
    ) as { ferramenta?: { nome: string } };
    expect(saida.ferramenta?.nome).not.toBe('classificar');
  });
  it('cancelar, menu e denúncia listada nunca pedem classificar (urgência é tratada antes, no ConversaService)', () => {
    for (const t of ['cancelar', 'menu', 'quero denunciar um desvio'])
      expect(
        (regras('assunto', t) as { ferramenta?: { nome: string } }).ferramenta
          ?.nome,
      ).not.toBe('classificar');
  });
});

describe('QA Parte 5: chat web', () => {
  const montar = () => {
    const redis = redisFalso();
    const itens = {
      disponivel: vi.fn(async () => true),
      registrar: vi.fn(),
      consultar: vi.fn(),
    };
    const servico = new ConversaService(
      redis as unknown as RedisService,
      itens as unknown as ItemService,
    );
    const orq = vi.fn<Orquestrar>(async () => {
      throw new Error('fora');
    });
    return { servico, itens, orq };
  };
  it('consulta web: malformado não chega ao banco e tem a mesma frase do inexistente', async () => {
    const { servico, itens } = montar();
    itens.consultar.mockResolvedValue(null);
    const a = await servico.consultar('s', "MT-' OR 1=1", true);
    const b = await servico.consultar('s', 'MT-INEXISTENTE', true);
    const c = await servico.consultar('s', 'xyz', true);
    expect(new Set([a, b, c]).size).toBe(1);
    expect(itens.consultar).toHaveBeenCalledTimes(1);
  });
  it('consulta web nunca devolve texto interno, nome ou telefone', async () => {
    const { servico, itens } = montar();
    itens.consultar.mockResolvedValue({
      situacao: 'Aprovado',
      resultadoTriagem: 'VIAVEL',
      texto: 'RESPOSTA SECRETA',
      atualizadoEm: new Date(),
      pendencias: [],
      minuta_resposta: null,
    });
    const r = await servico.consultar('s', 'MT-ABC', true);
    expect(r).not.toContain('RESPOSTA SECRETA');
  });
  it('registros indisponíveis recebem a mesma frase na web', async () => {
    const { servico, itens } = montar();
    itens.consultar.mockResolvedValue(null);
    const r = await servico.consultar('s', 'MT-ABC', true);
    itens.consultar.mockResolvedValue(null);
    expect(r).toBe(await servico.consultar('s', 'MT-XYZ', true));
  });
  it('não há limite de consultas bem-sucedidas no web; erradas bloqueiam depois de 5 (F-104)', async () => {
    const { servico, itens } = montar();
    itens.consultar.mockResolvedValue({
      situacao: 'Recebida',
      pendencias: [],
      atualizadoEm: new Date(),
    } as never);
    for (let i = 0; i < 30; i++)
      await expect(servico.consultar('s1', 'MT-A', true)).resolves.toContain(
        'Situação',
      );
    itens.consultar.mockResolvedValue(null);
    for (let i = 0; i < 5; i++)
      await expect(servico.consultar('s1', 'MT-B', true)).resolves.toContain(
        'Não encontrei',
      );
    await expect(servico.consultar('s1', 'MT-B', true)).resolves.toContain(
      'Muitas tentativas',
    );
  });
  it('acima de 30 mensagens o web recebe o aviso de limite, não resposta vazia', async () => {
    const { servico, orq } = montar();
    const duv = vi.fn(async () => 'x');
    let ultima = 'x';
    for (let i = 0; i < 33; i++)
      ultima = await servico.responder(
        'w',
        String(i),
        'oi',
        duv,
        orq,
        undefined,
        { web: true },
      );
    expect(ultima).toContain('muitas mensagens');
  });
});
