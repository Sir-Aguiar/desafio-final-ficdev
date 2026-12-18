// Textos como produção (QA-CPF2-01): nenhuma resposta ao cidadão pode dizer que é protótipo, ficção, homologação,
// dado de teste ou simulação. Nomes internos (nós, webhook, canal) ficam fora da varredura.
// Rodar: node --test n8n/testes/
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
const arquivos = readdirSync(new URL('../workflows/', import.meta.url)).filter((f) => f.endsWith('.json'));
const workflows = Object.fromEntries(arquivos.map((f) => [f.replace('.json', ''), JSON.parse(ler(`../workflows/${f}`))]));

const PROIBIDAS = /prot[oó]tipo|fict[ií]ci|homologa[cç]|dados? de teste|simulad|protocolo oficial|n[aã]o [eé] (um )?(protocolo )?oficial/i;
// Identificadores internos que não chegam ao cidadão: caminho do webhook, canal, nome de nó e as palavras do vocabulário do WF-02/WF-06.
const INTERNOS = [
  'saude-mt-homologacao',
  'Webhook privado de homologação',
  'Normalizar entrada de teste',
  "'HOMOLOGACAO'",
  '"ficticia"',
  '"ficticio"',
];

function textos(valor, saida = []) {
  if (typeof valor === 'string') saida.push(valor);
  else if (Array.isArray(valor)) valor.forEach((v) => textos(v, saida));
  else if (valor && typeof valor === 'object') Object.values(valor).forEach((v) => textos(v, saida));
  return saida;
}

const semInternos = (texto) => INTERNOS.reduce((t, i) => t.replaceAll(i, ''), texto);

for (const [nome, wf] of Object.entries(workflows)) {
  test(`${nome}: nenhum texto de nó fala em protótipo, fictício, homologação, dado de teste ou simulado`, () => {
    for (const no of wf.nodes) {
      for (const t of textos(no.parameters)) {
        const achou = PROIBIDAS.exec(semInternos(t));
        assert.equal(achou, null, `${nome} / ${no.name}: "${achou?.[0]}" em ...${achou ? t.slice(Math.max(0, achou.index - 40), achou.index + 60) : ''}`);
      }
    }
  });
}

test('WF-06, Compor resposta: a mensagem de registro (solicitação e manifestação) e as de erro passam na varredura', () => {
  const codigo = workflows['WF-06'].nodes.find((n) => n.name === 'Compor resposta').parameters.jsCode;
  const rodar = (pedido, saida) => {
    // eslint-disable-next-line no-new-func
    return new Function('$', '$input', codigo)(
      () => ({ first: () => ({ json: pedido }) }),
      { first: () => ({ json: saida }) },
    )[0].json.resposta;
  };
  const respostas = [
    rodar({ ferramenta: { nome: 'registrar' }, conversa: { fluxo: 'solicitacao' } }, { protocolo: 'MT-2026-0000001' }),
    rodar({ ferramenta: { nome: 'registrar' }, conversa: { fluxo: 'manifestacao' } }, { protocolo: 'MT-2026-0000002' }),
    rodar({ ferramenta: { nome: 'registrar' }, conversa: { fluxo: 'manifestacao' } }, { limite: true }),
    rodar({ ferramenta: { nome: 'registrar' }, conversa: { fluxo: 'manifestacao' } }, {}),
    rodar({ ferramenta: { nome: 'consultar' }, conversa: {} }, {}),
  ];
  assert.match(respostas[0], /Registrado\. Protocolo: MT-2026-0000001\nUm servidor vai analisar\./);
  for (const r of respostas) assert.equal(PROIBIDAS.exec(r), null, r);
});
