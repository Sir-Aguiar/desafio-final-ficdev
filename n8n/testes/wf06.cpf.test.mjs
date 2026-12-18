// Testes da etapa `cpf` do WF-06 e das garantias de F-120, F-122 e F-123 (Parte 11, fatia 1A, T2).
// Rodar: node --test n8n/testes/
// Sem dependências: executa o código do nó "Aplicar regras" como o n8n faz. Só CPFs fictícios.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const ler = (caminho) => readFileSync(new URL(caminho, import.meta.url), 'utf8');
const workflows = Object.fromEntries(
  readdirSync(new URL('../workflows/', import.meta.url)).map((f) => [f.replace('.json', ''), JSON.parse(ler(`../workflows/${f}`))]),
);
const casos = JSON.parse(ler('../../backend/src/modules/titular/cpf-casos.json'));
const codigo = workflows['WF-06'].nodes.find((n) => n.name === 'Aplicar regras').parameters.jsCode;

const TITULAR = '7c0b2f63-1d4e-4a57-9b43-0f2a6d8c1e55';
const TIPOS = { solicitacao: ['Inicial', 'Renovação'], manifestacao: ['Reclamação', 'Sugestão', 'Elogio', 'Solicitação de providências', 'Denúncia'] };
const CENARIOS = { medicamento: { rotulo: 'Medicamento', indicacao: 'Tipo', detalhe: 'Medicamento', perguntaDetalhe: 'Qual medicamento?' } };

function regras(conversa, texto) {
  const body = { texto, conversa, sessao: 's', canal: 'WEB', novo_id: 'n', tipos: TIPOS, cenarios: CENARIOS, limite_texto: 500, registro_disponivel: true };
  // eslint-disable-next-line no-new-func
  return new Function('$input', codigo)({ first: () => ({ json: { body } }) })[0].json;
}
const soli = { passo: 'cpf', fluxo: 'solicitacao', cenario: 'medicamento' };

test('tabela cpf-casos.json: válidos nunca são aceitos como inválidos e inválidos contam tentativa', () => {
  for (const c of casos.validos) {
    const saida = regras(soli, c.entrada);
    // O n8n não grava titular: o número nunca volta, nem como tentativa inválida.
    assert.equal(saida.conversa.cpfTentativas, undefined, c.entrada);
    assert.equal(saida.conversa.passo, 'cpf');
    assert.ok(!JSON.stringify(saida).includes(c.digitos), c.entrada);
  }
  for (const c of casos.invalidos) {
    const saida = regras(soli, c.entrada);
    assert.equal(saida.conversa.cpfTentativas, 1, `${c.entrada} (${c.motivo})`);
    assert.equal(saida.conversa.passo, 'cpf');
    assert.ok(!JSON.stringify(saida).replace(/\D/g, '').includes(c.entrada.replace(/\D/g, '')) || c.entrada.replace(/\D/g, '').length < 11);
  }
});

test('três inválidos oferecem seguir sem CPF; 1 recusa; 2 volta ao menu; sem ferramenta nem IA', () => {
  const terceiro = regras({ ...soli, cpfTentativas: 2 }, '529.982.247-26');
  assert.equal(terceiro.conversa.cpfTentativas, 3);
  assert.match(terceiro.resposta, /1\. Seguir sem CPF/);
  assert.equal(terceiro.ferramenta, undefined);
  const recusa = regras({ ...soli, cpfTentativas: 3 }, '1');
  assert.deepEqual(recusa.conversa, { passo: 'menu', cpfStatus: 'RECUSADO' });
  assert.equal(regras({ ...soli, cpfTentativas: 3 }, '2').conversa.passo, 'mais');
  assert.equal(regras({ ...soli, cpfTentativas: 3 }, 'qualquer coisa').conversa.passo, 'cpf');
});

for (const frase of ['prefiro não informar', 'Não quero informar', 'recuso', 'sem cpf', 'pular', 'prefiro nao', 'Prefiro não informar.', 'Prefiro não informar!', 'pular.']) {
  test(`recusa "${frase}" vira RECUSADO, só informativo`, () => {
    const saida = regras({ passo: 'cpf', fluxo: 'manifestacao', tipo: 'Reclamação' }, frase);
    assert.deepEqual(saida.conversa, { passo: 'menu', cpfStatus: 'RECUSADO' });
    assert.equal(saida.ferramenta, undefined);
  });
}

test('na etapa cpf nenhuma saída leva ferramenta (classificar/OpenAI) nem o texto do cidadão', () => {
  for (const texto of ['529.982.247-25', '529.982.247-26', 'texto qualquer com palavras de IA', 'quero uma consulta', 'denúncia de fraude', 'bom dia, tudo bem']) {
    const saida = regras({ ...soli }, texto);
    assert.equal(saida.ferramenta, undefined, texto);
    assert.ok(!JSON.stringify(saida).includes(texto), texto);
  }
});

test('fluxo da solicitação: consentimento leva ao cpf, e só depois ao tipo', () => {
  const saida = regras({ passo: 'ciencia', fluxo: 'solicitacao', cenario: 'medicamento' }, '1');
  assert.equal(saida.conversa.passo, 'cpf');
  const comTipo = regras({ passo: 'ciencia', fluxo: 'solicitacao', cenario: 'medicamento', tipo: 'Inicial' }, 'sim');
  assert.equal(comTipo.conversa.passo, 'cpf');
});

test('fluxo da manifestação identificada: consentimento -> tipo -> cpf; titular preservado depois', () => {
  assert.equal(regras({ passo: 'ciencia', fluxo: 'manifestacao' }, '1').conversa.passo, 'tipo');
  assert.equal(regras({ passo: 'tipo', fluxo: 'manifestacao' }, '1').conversa.passo, 'cpf');
  const informado = { passo: 'municipio', fluxo: 'manifestacao', tipo: 'Reclamação', titularRef: TITULAR, cpfMascara: '***.***.***-25', cpfStatus: 'INFORMADO', cpfTentativas: 0 };
  const saida = regras(informado, 'Sinop');
  assert.equal(saida.conversa.passo, 'texto');
  for (const campo of ['titularRef', 'cpfMascara', 'cpfStatus', 'cpfTentativas']) assert.equal(saida.conversa[campo], informado[campo], campo);
  // Com o titular já informado, o tipo não pede o CPF de novo.
  assert.equal(regras({ ...informado, passo: 'tipo', tipo: undefined }, '1').conversa.passo, 'municipio');
});

test('denúncia nunca entra na etapa cpf e perde titular e CPF (F-122, RF-CR-07)', () => {
  const denuncia = regras({ passo: 'tipo', fluxo: 'manifestacao' }, '5');
  assert.equal(denuncia.conversa.tipo, 'Denúncia');
  assert.equal(denuncia.conversa.passo, 'ciencia');
  const aposCiencia = regras({ passo: 'ciencia', fluxo: 'manifestacao', tipo: 'Denúncia' }, '1');
  assert.equal(aposCiencia.conversa.passo, 'municipio');
  const virou = regras({ passo: 'tipo', fluxo: 'manifestacao', titularRef: TITULAR, cpfMascara: '***.***.***-25', cpfStatus: 'INFORMADO' }, '5');
  for (const campo of ['titularRef', 'cpfMascara', 'cpfStatus', 'cpfTentativas']) assert.equal(virou.conversa[campo], undefined, campo);
  const dentro = regras({ passo: 'cpf', fluxo: 'manifestacao', tipo: 'Denúncia', titularRef: TITULAR }, '529.982.247-25');
  assert.equal(dentro.conversa.passo, 'municipio');
  assert.equal(dentro.conversa.titularRef, undefined);
});

test('cancelar e menu valem na etapa; tchau encerra', () => {
  assert.equal(regras(soli, 'cancelar').conversa.passo, 'mais');
  assert.match(regras(soli, 'cancelar').resposta, /descartados/);
  assert.equal(regras(soli, 'menu').conversa.passo, 'menu');
});

test('CPF digitado fora da etapa vira [CPF] antes de entrar no estado', () => {
  const saida = regras({ passo: 'municipio', fluxo: 'manifestacao', tipo: 'Elogio' }, 'Sinop 529.982.247-25');
  assert.equal(saida.conversa.municipio, 'Sinop [CPF]');
  const relato = regras({ passo: 'texto', fluxo: 'manifestacao', tipo: 'Elogio' }, 'meu cpf 52998224725 e o atendimento foi bom');
  assert.ok(!JSON.stringify(relato).includes('52998224725'));
  // Dígitos que não são um CPF não são tocados.
  assert.equal(regras({ passo: 'municipio', fluxo: 'manifestacao', tipo: 'Elogio' }, 'Sinop 529.982.247-26').conversa.municipio, 'Sinop 529.982.247-26');
});

test('F-123: nenhum workflow guarda execução e nenhum nó loga ou imprime o texto', () => {
  for (const [nome, w] of Object.entries(workflows)) {
    assert.equal(w.settings.saveDataErrorExecution, 'none', nome);
    assert.equal(w.settings.saveDataSuccessExecution, 'none', nome);
    assert.equal(w.settings.saveManualExecutions, false, nome);
    assert.equal(w.settings.saveExecutionProgress, false, nome);
    for (const n of w.nodes) {
      assert.doesNotMatch(n.parameters.jsCode ?? '', /console\.|\$execution\.customData|logger/, `${nome} ${n.name}`);
      assert.ok(!/langchain|openai/i.test(n.type), `${nome} ${n.name}: nó de IA`);
    }
  }
});

test('WF-06: nada do texto do cidadão vai à trilha nem a chamadas fora do backend; classificar só fora da etapa cpf', () => {
  const nos = workflows['WF-06'].nodes;
  for (const n of nos.filter((x) => x.type === 'n8n-nodes-base.httpRequest')) {
    assert.match(n.parameters.url, /^(=\{\{ 'http:\/\/backend-node:3000\/|http:\/\/backend-node:3000\/)/, n.name);
    if (n.name.startsWith('Trilha ')) assert.doesNotMatch(n.parameters.jsonBody, /\.texto|\.text\b|cpf/i, n.name);
  }
  // A chamada à OpenAI (ferramenta classificar) só nasce do ramo 'precisa_ia', fora do `case 'cpf'`.
  const trecho = codigo.slice(codigo.indexOf("case 'cpf': {"));
  const bloco = trecho.slice(0, trecho.indexOf("case 'municipio'"));
  assert.doesNotMatch(bloco.replace(/\/\/.*$/gm, ''), /ferramenta|classificar|porAssunto/);
});

test('api_outbox e envelopes do chatbot_hml recusam CPF (schema idempotente)', () => {
  const sql = ler('../schema.sql');
  assert.match(sql, /CREATE OR REPLACE FUNCTION chatbot_hml\.contem_cpf/);
  for (const t of ['chat_sessions', 'processed_messages', 'atendimentos', 'minutas', 'manifestacoes', 'api_outbox'])
    assert.match(sql, new RegExp(`\\('${t}', '\\w+'\\)`), t);
  assert.match(sql, /IF NOT EXISTS \(\s*SELECT FROM pg_constraint/);
  assert.match(sql, /NOT VALID/);
  // QA-CPF-03: só a chave cpf e ddd.ddd.ddd-dd; número de 11 dígitos (telefone) não é CPF.
  assert.doesNotMatch(sql, /IN \('string', 'number'\)/);
  assert.match(sql, /\\d\{3\}\\\.\\d\{3\}\\\.\\d\{3\}-\\d\{2\}/);
  // QA-CPF-03: só a chave cpf e ddd.ddd.ddd-dd; número de 11 dígitos (telefone) não é CPF.
  assert.doesNotMatch(sql, /IN \('string', 'number'\)/);
  assert.match(sql, /\\d\{3\}\\\.\\d\{3\}\\\.\\d\{3\}-\\d\{2\}/);
  for (const [nome, w] of Object.entries(workflows)) assert.ok(!/"cpf"|\bcpf\s*:/i.test(JSON.stringify(w).replace(/cpf[A-Za-z]+|[A-Za-z_]+cpf/gi, '')) || nome === 'WF-06', nome);
});

// QA-CPF-01: a mesma tabela do backend (cpf-casos.json) vale para o mascaramento do WF-06.
test('mascaramento: variações de separador viram [CPF]; telefone, protocolo e data ficam', () => {
  const fora = { passo: 'texto', fluxo: 'manifestacao', tipo: 'Elogio', municipio: 'Sinop' };
  for (const caso of casos.mascaramento.casos) {
    const saida = regras(fora, `veja ${caso} ok`);
    assert.ok(!/\d/.test(saida.conversa.texto), caso);
    assert.match(saida.conversa.texto, /\[CPF\]/, caso);
  }
  for (const caso of casos.preservar.casos)
    assert.equal(regras(fora, caso).conversa.texto, caso, caso);
});

// QA-CPF-02 (F-104, CA-CR-10): o n8n nunca consulta sozinho; pede o CPF e deixa a regra fixa ao NestJS.
test('consulta de protocolo pede o CPF e não chama ferramenta nem IA', () => {
  for (const [passo, texto] of [['protocolo', 'MT-ABC123'], ['menu', 'quero consultar MT-ABC123']]) {
    const saida = regras({ passo }, texto);
    assert.equal(saida.ferramenta, undefined, texto);
    assert.equal(saida.conversa.passo, 'consulta_cpf', texto);
    assert.equal(saida.conversa.protocoloConsulta, 'MT-ABC123', texto);
    assert.match(saida.resposta, /CPF do titular/);
  }
  const defesa = regras({ passo: 'consulta_cpf', protocoloConsulta: 'MT-ABC123' }, '529.982.247-25');
  assert.equal(defesa.ferramenta, undefined);
  assert.equal(defesa.conversa.passo, 'consulta_cpf');
  assert.ok(!JSON.stringify(defesa).includes('52998224725'));
});
