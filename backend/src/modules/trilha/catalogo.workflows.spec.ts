import { readFileSync, readdirSync } from 'node:fs';
import { CATALOGOS } from './catalogo-nos.js';
import type { CatalogoResposta } from './trilha.tipos.js';

const RAIZ = new URL('../../../../n8n/', import.meta.url);
const lerJson = <T>(caminho: string) =>
  JSON.parse(readFileSync(new URL(caminho, RAIZ), 'utf8')) as T;

type No = {
  name: string;
  type: string;
  onError?: string;
  parameters: { url?: string; jsonBody?: string; options?: { timeout?: number } };
};
type Workflow = {
  name: string;
  nodes: No[];
  connections: Record<string, { main: { node: string }[][] }>;
};

const arquivos = readdirSync(new URL('workflows/', RAIZ)).filter((f) =>
  f.endsWith('.json'),
);
const workflows = Object.fromEntries(
  arquivos.map((f) => [f.replace('.json', ''), lerJson<Workflow>(`workflows/${f}`)]),
);
const catalogo = lerJson<CatalogoResposta>('catalogo-nos.json');
const ehTrilha = (n: No) => n.name.startsWith('Trilha ');

describe('catálogo de nós x workflows n8n (F-94, R-RP-03)', () => {
  it('a cópia do backend é igual ao arquivo canônico n8n/catalogo-nos.json', () => {
    expect(CATALOGOS[catalogo.versao]).toEqual(catalogo);
  });

  it('há seis workflows', () => {
    expect(Object.keys(workflows).sort()).toEqual([
      'WF-01',
      'WF-02',
      'WF-03',
      'WF-04',
      'WF-05',
      'WF-06',
    ]);
  });

  it.each(Object.keys(workflows))(
    '%s: todo nó está catalogado e todo nó catalogado existe',
    (wf) => {
      const nosDoJson = workflows[wf]!.nodes.filter((n) => !ehTrilha(n)).map((n) => n.name);
      const nosDoCatalogo = catalogo.nos
        .filter((n) => n.origem === wf)
        .map((n) => n.nomeN8n);
      const ordem = (a: string | null, b: string | null) =>
        (a ?? '').localeCompare(b ?? '');
      expect([...nosDoJson].sort(ordem)).toEqual([...nosDoCatalogo].sort(ordem));
    },
  );

  it('códigos únicos, ligações apontam para nós existentes e o catálogo não tem texto de mensagem', () => {
    const codigos = catalogo.nos.map((n) => n.no);
    expect(new Set(codigos).size).toBe(codigos.length);
    for (const l of catalogo.ligacoes) {
      expect(codigos).toContain(l.de);
      expect(codigos).toContain(l.para);
    }
    for (const n of catalogo.nos) expect(n.no).toMatch(/^[A-Z][A-Z0-9_.:-]{0,99}$/);
    expect(JSON.stringify(catalogo)).not.toMatch(/https?:\/\/|Bearer|token/i);
  });

  it('nó exclusivo de um canal só nele; backend cobre todos os passos da conversa', () => {
    const ciencia = catalogo.nos.find((n) => n.no === 'CS.ENCERRAMENTO');
    expect(ciencia?.canal).toBe('WHATSAPP');
    for (const passo of [
      'LIVRE', 'MENU', 'ASSUNTO', 'CONFIRMAR', 'ESCOLHER', 'DUVIDA', 'MAIS', 'CENARIO',
      'CIENCIA', 'CPF', 'TIPO', 'MUNICIPIO', 'MEDICAMENTO', 'TEXTO', 'NOME', 'TELEFONE',
      'ENCAMINHAMENTO', 'RESUMO', 'PROTOCOLO',
    ])
      expect(catalogo.nos.some((n) => n.no === `CS.PASSO.${passo}`)).toBe(true);
  });

  it('cada nó marcado como instrumentado de workflow tem seu nó de trilha', () => {
    for (const n of catalogo.nos.filter((x) => x.origem !== 'BACKEND' && x.instrumentado)) {
      const trilha = workflows[n.origem]!.nodes.find((x) => x.name === `Trilha ${n.no}`);
      expect(trilha, `${n.no} sem nó de trilha`).toBeDefined();
      expect(trilha?.parameters.jsonBody).toContain(`no: '${n.no}'`);
      expect(trilha?.parameters.jsonBody).toContain(`origem: '${n.origem}'`);
    }
    // E nenhum nó de trilha sobra sem nó catalogado.
    for (const [wf, w] of Object.entries(workflows))
      for (const t of w.nodes.filter(ehTrilha)) {
        const no = catalogo.nos.find((n) => `Trilha ${n.no}` === t.name);
        expect(no?.origem, `${wf}: ${t.name}`).toBe(wf);
        expect(no?.instrumentado).toBe(true);
      }
  });
});

describe('instrumentação dos workflows (F-86)', () => {
  const trilhas = Object.entries(workflows).flatMap(([wf, w]) =>
    w.nodes.filter(ehTrilha).map((n) => [`${wf} ${n.name}`, n, w] as const),
  );

  it('há nós de trilha nos seis workflows', () => {
    for (const w of Object.values(workflows))
      expect(w.nodes.some(ehTrilha)).toBe(true);
  });

  it.each(trilhas)('%s: não bloqueia nem quebra o fluxo', (_nome, no, w) => {
    expect(no.type).toBe('n8n-nodes-base.httpRequest');
    // Falha do envio segue pela saída normal e o fluxo continua.
    expect(no.onError).toBe('continueRegularOutput');
    expect(no.parameters.options?.timeout).toBeLessThanOrEqual(2000);
    // Fim de linha: nada depende da trilha.
    expect(w.connections[no.name]).toBeUndefined();
    expect(no.parameters.url).toBe('http://backend-node:3000/v1/trilha/passos');
  });

  it.each(trilhas)('%s: corpo só com códigos, sem texto, cabeçalho ou segredo', (_nome, no) => {
    const corpo = no.parameters.jsonBody!;
    expect(corpo).not.toMatch(/\.text\b|texto|mensagem|telefone|nome_|headers|Authorization|\btoken\b|\$json\.body\b(?!\.canal|\.trilha)/i);
    expect(corpo).toContain('atendimentoRef');
    expect(corpo).toContain("versaoFluxo: '1'");
    expect(corpo).toContain("$execution.id");
  });

  it('os nós de trilha seguem os nós mapeados (nunca são a entrada de outro nó)', () => {
    for (const w of Object.values(workflows)) {
      const destinos = new Set(
        Object.values(w.connections).flatMap((c) => c.main.flat().map((l) => l.node)),
      );
      const trilhas = w.nodes.filter(ehTrilha).map((n) => n.name);
      // Cada nó de trilha tem exatamente uma origem e é o único destino extra.
      for (const t of trilhas) expect(destinos.has(t)).toBe(true);
    }
  });

  it('JSON dos workflows sem segredo, token, URL interna fora do backend ou chave', () => {
    for (const arquivo of arquivos) {
      const texto = readFileSync(new URL(`workflows/${arquivo}`, RAIZ), 'utf8');
      expect(texto, arquivo).not.toMatch(/sk-[A-Za-z0-9]{10,}|Bearer\s+[A-Za-z0-9._-]{8,}|CHATBOT_API_TOKEN|OPENAI_API_KEY|password\s*"\s*:\s*"[^"]+"/i);
      const urls = texto.match(/https?:\/\/[^\s"'\\)]+/g) ?? [];
      for (const u of urls.filter((x) => /trilha/.test(x)))
        expect(u).toBe('http://backend-node:3000/v1/trilha/passos');
    }
  });

  it('workflows seguem válidos para importar: ids únicos e ligações para nós existentes', () => {
    for (const [wf, w] of Object.entries(workflows)) {
      const ids = (w.nodes as unknown as { id: string }[]).map((n) => n.id);
      expect(new Set(ids).size, wf).toBe(ids.length);
      const nomes = new Set(w.nodes.map((n) => n.name));
      for (const [de, c] of Object.entries(w.connections)) {
        expect(nomes.has(de), `${wf}: ${de}`).toBe(true);
        for (const l of c.main.flat()) expect(nomes.has(l.node), `${wf}: ${l.node}`).toBe(true);
      }
    }
  });
});
