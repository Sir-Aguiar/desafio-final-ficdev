// F-119 / CA-CR-02: prova automática de que nenhuma chamada à OpenAI (chat,
// transcrição, embedding) leva o CPF em forma nenhuma, e de que não há ponto de
// chamada fora da lista interceptada. Só CPF fictício; OpenAI e n8n simulados.
import { readFileSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import type { EnvService } from '../../config/env.service.js';
import { redisFalso } from '../../../test/redis-falso.js';
import type { RedisService } from '../../infra/redis/redis.service.js';
import { EmbeddingService } from '../../infra/openai/embedding.service.js';
import { GeracaoService } from '../../infra/openai/geracao.service.js';
import { TranscricaoOpenAiService } from '../../infra/openai/transcricao.service.js';
import type { AuditoriaService } from '../auditoria/auditoria.service.js';
import { ConversaService } from '../chatbot/conversa.service.js';
import { fluxoN8n } from '../chatbot/fluxo-n8n.js';
import type { ItemService } from '../item/item.service.js';
import { RagService } from '../rag/rag.service.js';
import type { TrechoRepository } from '../rag/repositories/trecho.repository.js';
import { RespostaService } from '../rag/resposta.service.js';
import type { TitularService } from '../titular/titular.service.js';
import { IaService } from './ia.service.js';
import type { UsoOpenAiService } from './uso-openai.service.js';

const DIGITOS = '52998224725';
// Formas simples e as variações de separador da tabela comum (cpf-casos.json, QA-CPF-01).
const VARIACOES = (
  JSON.parse(
    readFileSync(new URL('../titular/cpf-casos.json', import.meta.url), 'utf8'),
  ) as { mascaramento: { casos: string[] } }
).mascaramento.casos;
const FORMAS = [
  '529.982.247-25',
  DIGITOS,
  '529 982 247 25',
  '529-982-247-25',
  ...VARIACOES,
];
const OPENAI = 'https://openai.invalid/v1';
const N8N_DUVIDA = 'http://n8n:5678/webhook/saude-mt-homologacao';
const N8N_FLUXO = 'http://n8n:5678/webhook/atendimento-mt';

type Chamada = { url: string; corpo: string };
let chamadas: Chamada[] = [];

async function corpoComoTexto(corpo: unknown): Promise<string> {
  if (typeof corpo === 'string') return corpo;
  if (corpo instanceof FormData) {
    const partes: string[] = [];
    for (const [nome, valor] of corpo.entries())
      partes.push(
        nome,
        typeof valor === 'string'
          ? valor
          : `${valor.name}:${valor.type}:${Buffer.from(await valor.arrayBuffer()).toString('latin1')}`,
      );
    return partes.join('\n');
  }
  return corpo === undefined || corpo === null ? '' : JSON.stringify(corpo);
}

/** Todas as chamadas de saída passam por aqui. Toda a OpenAI responde 500: o corpo já foi registrado. */
function simularRede() {
  chamadas = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: { body?: unknown }) => {
      chamadas.push({
        url: String(url),
        corpo: await corpoComoTexto(init?.body),
      });
      if (String(url) === N8N_FLUXO)
        return Response.json({
          resposta: 'Posso ajudar em algo mais?',
          conversa: { passo: 'mais' },
          acao: 'duvida',
        });
      if (String(url) === N8N_DUVIDA)
        return Response.json({ mensagem: 'Resposta do acervo.' });
      return new Response('{}', { status: 500 });
    }),
  );
}

const levaCpf = (texto: string) =>
  texto.replace(/\D/g, '').includes(DIGITOS) ||
  texto.includes('529.982.247') ||
  texto.includes('982.247-25');

function esperarSemCpf(filtro: (c: Chamada) => boolean) {
  const alvo = chamadas.filter(filtro);
  for (const c of alvo) expect(levaCpf(c.corpo), c.url).toBe(false);
  return alvo;
}

const env = {
  get: (k: string) =>
    ({
      OPENAI_API_KEY: 'sk-teste-fictício',
      OPENAI_BASE_URL: OPENAI,
      OPENAI_MODELO: 'modelo-teste',
      OPENAI_PRECO_ENTRADA: 0,
      OPENAI_PRECO_SAIDA: 0,
      OPENAI_TRANSCRICAO_MODELO: 'transcricao-teste',
      OPENAI_TRANSCRICAO_PRECO_ENTRADA: 0,
      OPENAI_TRANSCRICAO_PRECO_SAIDA: 0,
      RAG_DISTANCIA_MAXIMA: 0.6,
    })[k],
} as unknown as EnvService;
const uso = {
  registrar: vi.fn(async () => undefined),
} as unknown as UsoOpenAiService;
const auditoria = {
  receber: vi.fn(async () => ({})),
} as unknown as AuditoriaService;

describe('F-119: a OpenAI nunca recebe o CPF', () => {
  beforeEach(simularRede);
  afterEach(() => vi.unstubAllGlobals());

  describe.each(FORMAS)('CPF "%s" em texto livre', (cpf) => {
    const frase = `Preciso do medicamento. Meu CPF é ${cpf} e o da minha mãe também ${cpf}.`;

    it('chat: classificar, pré-veredito, gerar', async () => {
      const ia = new IaService(env, uso);
      await ia.classificar('WEB', `como pego medicamento ${cpf}`);
      await ia.preVeredito({
        cenario: `Medicamento ${cpf}`,
        detalhe: frase,
        indicacao: `Sim ${cpf}`,
        trechos: [{ titulo: `Trecho ${cpf}`, texto: frase }],
      });
      await new GeracaoService(env, uso)
        .gerar(`Instrução ${cpf}`, frase, {
          canal: 'WEB',
          etapa: 'responder',
          versaoPrompt: 'v1',
          sinal: new AbortController().signal,
        })
        .catch(() => undefined);
      const chat = esperarSemCpf((c) => c.url === `${OPENAI}/chat/completions`);
      expect(chat.length).toBeGreaterThanOrEqual(2);
      expect(chat.some((c) => c.corpo.includes('[CPF]'))).toBe(true);
    });

    it('embedding: direto, busca de trechos (estruturada e livre) e resposta', async () => {
      const embeddings = new EmbeddingService(env, uso);
      await embeddings
        .vetorizar(frase, { canal: 'WEB', workflow: 'BUSCAR_TRECHOS' })
        .catch(() => undefined);
      const trechos = {
        servicoAtivoPorCodigo: vi.fn(async () => ({ id: 's1' })),
        servicosAtivos: vi.fn(async () => []),
        buscar: vi.fn(async () => []),
      } as unknown as TrechoRepository;
      const rag = new RagService(trechos, embeddings, env, auditoria);
      const dto = {
        pergunta: frase,
        servicoCodigo: 'SES01',
        limite: 4,
        canal: 'WEB' as const,
      };
      await rag.buscar(dto).catch(() => undefined);
      await rag.recuperar(dto, undefined, true).catch(() => undefined);
      await new RespostaService(rag, new GeracaoService(env, uso), auditoria)
        .responder({ ...dto, contexto: `contexto ${cpf}` })
        .catch(() => undefined);
      const emb = esperarSemCpf((c) => c.url === `${OPENAI}/embeddings`);
      expect(emb.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('transcrição: o envio à OpenAI não leva texto com CPF (só o arquivo de áudio)', async () => {
    const pasta = await mkdtemp(join(tmpdir(), 'cpf-f119-'));
    try {
      const arquivo = join(pasta, 'audio.ogg');
      await writeFile(
        arquivo,
        Buffer.from([0x4f, 0x67, 0x67, 0x53, 0, 1, 2, 3]),
      );
      await new TranscricaoOpenAiService(env, uso)
        .transcrever(arquivo, 'audio/ogg', 'ogg', 'WEB')
        .catch(() => undefined);
    } finally {
      await rm(pasta, { recursive: true, force: true });
    }
    const t = esperarSemCpf((c) => c.url === `${OPENAI}/audio/transcriptions`);
    expect(t).toHaveLength(1);
  });

  describe('fluxos da conversa, do canal até a saída', () => {
    function montar() {
      const redis = redisFalso();
      const itens = {
        disponivel: vi.fn(async () => true),
        registrar: vi.fn(async () => 'MT-ABC123'),
        consultar: vi.fn(async () => null),
        complementar: vi.fn(async () => true),
      };
      const titulares = {
        obterOuCriar: vi.fn(async () => ({
          ref: '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55',
          mascara: '***.***.***-25',
        })),
      };
      const servico = new ConversaService(
        redis as unknown as RedisService,
        itens as unknown as ItemService,
        undefined,
        undefined,
        titulares as unknown as TitularService,
      );
      let n = 0;
      // Igual aos controladores: o texto bruto entra em fluxoN8n e em responder.
      const enviar = (texto: string) => {
        const id = `m${++n}`;
        const { duvida, orquestrar } = fluxoN8n({
          canal: 'WEB',
          hmlKey: 'chave-teste',
          sessionId: 'sessao',
          messageId: id,
          texto,
        });
        return servico.responder('sessao', id, texto, duvida, orquestrar);
      };
      const estado = (conversa: object) =>
        redis.dados.set(
          'chatbot:wa:conversa:sessao',
          JSON.stringify({
            conversa: { atualizadoEm: Date.now(), ...conversa },
          }),
        );
      return { enviar, estado, itens, titulares, redis };
    }

    it('CA-CR-03: o CPF digitado na etapa não provoca nenhuma chamada de saída', async () => {
      const { enviar, estado } = montar();
      estado({ passo: 'cpf', fluxo: 'solicitacao', cenario: 'medicamento' });
      await enviar('529.982.247-25');
      expect(chamadas).toHaveLength(0);
    });

    it.each(FORMAS)(
      'dúvida com "%s" no texto: n8n, e daí a OpenAI, recebe [CPF]',
      async (cpf) => {
        const { enviar } = montar();
        await enviar(`como pego medicamento? meu cpf é ${cpf}`);
        expect(chamadas.length).toBeGreaterThan(0);
        esperarSemCpf(() => true);
        expect(chamadas.some((c) => c.corpo.includes('[CPF]'))).toBe(true);
      },
    );

    it.each([
      'texto',
      'medicamento',
      'nome',
      'municipio',
      'duvida',
      'menu',
    ] as const)(
      'CPF digitado no passo "%s" do fluxo identificado não sai em nenhuma chamada',
      async (passo) => {
        const { enviar, estado, redis } = montar();
        estado({
          passo,
          fluxo: 'solicitacao',
          cenario: 'medicamento',
          tipo: 'Inicial',
        });
        for (const cpf of FORMAS) await enviar(`resposta ${cpf}`);
        esperarSemCpf(() => true);
        expect(levaCpf(JSON.stringify([...redis.dados.values()]))).toBe(false);
      },
    );

    it('consulta e complemento: o texto com CPF é mascarado antes de gravar e de seguir', async () => {
      const { enviar, itens } = montar();
      await enviar(`complementar MT-ABC123 1 meu cpf ${FORMAS[0]}`);
      expect(itens.complementar).toHaveBeenCalledWith(
        'MT-ABC123',
        'sessao',
        1,
        'meu cpf [CPF]',
      );
      await enviar(`consultar MT-ABC123 ${FORMAS[2]}`);
      esperarSemCpf(() => true);
    });

    it('denúncia com CPF no relato: nada de CPF sai (e nada vai à OpenAI)', async () => {
      const { enviar, estado } = montar();
      estado({ passo: 'texto', fluxo: 'manifestacao', tipo: 'Denúncia' });
      await enviar(`o diretor, cpf ${FORMAS[0]}, desviou verba`);
      esperarSemCpf(() => true);
      expect(chamadas.every((c) => !c.url.startsWith(OPENAI))).toBe(true);
    });
  });
});

describe('F-119: nenhum ponto de chamada à OpenAI fora da lista interceptada', () => {
  const raiz = new URL('../../', import.meta.url).pathname;

  async function arquivos(pasta: string): Promise<string[]> {
    const itens = await readdir(pasta, { withFileTypes: true });
    const filhos = await Promise.all(
      itens.map((i) =>
        i.isDirectory()
          ? i.name === 'generated'
            ? Promise.resolve<string[]>([])
            : arquivos(join(pasta, i.name))
          : Promise.resolve([join(pasta, i.name)]),
      ),
    );
    return filhos.flat();
  }

  it('só estes quatro arquivos do backend falam com a OpenAI, e todos mascaram o CPF', async () => {
    const fontes = (await arquivos(raiz)).filter(
      (a) => a.endsWith('.ts') && !a.endsWith('.spec.ts'),
    );
    const falam: string[] = [];
    for (const arquivo of fontes) {
      const texto = await readFile(arquivo, 'utf8');
      const chamaOpenAi =
        /OPENAI_BASE_URL/.test(texto) ||
        /\/(chat\/completions|embeddings|audio\/transcriptions)\b/.test(
          texto,
        ) ||
        /api\.openai\.com/.test(texto) ||
        /from ['"]openai['"]/.test(texto);
      if (!chamaOpenAi) continue;
      falam.push(relative(raiz, arquivo));
      if (/fetch\(/.test(texto) && !/transcricao/.test(arquivo))
        expect(texto, `${arquivo} deve usar mascararCpf`).toMatch(
          /mascararCpf|mascarar\(/,
        );
    }
    // Os que não usam fetch (config) não contam: a lista é a dos que enviam.
    const enviam = falam.filter((f) => f !== 'config/env.schema.ts');
    expect(enviam.sort()).toEqual(
      [
        'infra/openai/embedding.service.ts',
        'infra/openai/geracao.service.ts',
        'infra/openai/transcricao.service.ts',
        'modules/ia/ia.service.ts',
      ].sort(),
    );
  });

  it('nenhum workflow do n8n chama a OpenAI direto: tudo passa pelas ferramentas do backend', async () => {
    const pasta = new URL('../../../../n8n/workflows/', import.meta.url)
      .pathname;
    const workflows = (await readdir(pasta)).filter((f) => f.endsWith('.json'));
    expect(workflows.length).toBeGreaterThan(0);
    for (const nome of workflows) {
      const json = await readFile(join(pasta, nome), 'utf8');
      expect(json, nome).not.toMatch(/api\.openai\.com/i);
      expect(json, nome).not.toMatch(
        /openAiApi|n8n-nodes-langchain|nodes-base\.openAi/i,
      );
    }
  });

  it('o pacote openai (SDK) não é dependência: toda chamada passa pelos serviços acima', async () => {
    const pacote = JSON.parse(
      await readFile(new URL('../../../package.json', import.meta.url), 'utf8'),
    ) as { dependencies: Record<string, string> };
    expect(Object.keys(pacote.dependencies)).not.toContain('openai');
  });
});
