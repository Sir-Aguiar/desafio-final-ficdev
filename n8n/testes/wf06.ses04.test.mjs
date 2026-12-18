// Testes do documento de apoio (SES04 e demais solicitações) no WF-06 (Parte 11). Rodar: node --test n8n/testes/wf06.ses04.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const wf = JSON.parse(readFileSync(new URL('../workflows/WF-06.json', import.meta.url), 'utf8'));
const codigo = wf.nodes.find((n) => n.name === 'Aplicar regras').parameters.jsCode;
const TIPOS = { solicitacao: ['Inicial', 'Renovação'], manifestacao: ['Reclamação', 'Elogio'] };
const CENARIOS = {
  medicamento: { rotulo: 'Medicamento', indicacao: 'Tipo', detalhe: 'Medicamento', perguntaDetalhe: 'Qual medicamento?', documentoApoio: { rotulo: 'receita, laudo ou LME', pergunta: 'Você tem a receita, o laudo ou o LME? Se existir, pode ser também uma decisão judicial. Responda "pular" ou "não tenho".' } },
  consulta: { rotulo: 'Consulta', indicacao: 'Tipo', detalhe: 'Especialidade', perguntaDetalhe: 'Qual especialidade?', documentoApoio: { rotulo: 'encaminhamento médico', pergunta: 'Você tem o documento de encaminhamento médico? Se existir, pode ser também uma decisão judicial. Responda "pular" ou "não tenho".' } },
  exame: { rotulo: 'Exame', indicacao: 'Indicado', detalhe: 'Exame', perguntaDetalhe: 'Qual exame?', perguntaIndicacao: 'O médico indicou o exame?', documentoApoio: { rotulo: 'pedido médico', pergunta: 'Você tem o pedido médico do exame? Se existir, pode ser também uma decisão judicial. Responda "pular" ou "não tenho".' } },
};

function regras(conversa, texto) {
  const body = { texto, conversa, sessao: 's', canal: 'WEB', novo_id: 'n', tipos: TIPOS, cenarios: CENARIOS, limite_texto: 500, registro_disponivel: true };
  // eslint-disable-next-line no-new-func
  return new Function('$input', codigo)({ first: () => ({ json: { body } }) })[0].json;
}
const base = { fluxo: 'solicitacao', cpfStatus: 'OK' };

test('tipo: SES04 (sem perguntaIndicacao) usa Inicial/Renovação, não sim/não/não sei', () => {
  const s = regras({ ...base, passo: 'tipo', cenario: 'consulta' }, '2');
  assert.equal(s.conversa.tipo, 'Renovação');
  assert.equal(regras({ ...base, passo: 'tipo', cenario: 'consulta' }, 'sim').conversa.tipo, undefined);
});

test('tipo: cenário com perguntaIndicacao continua sim/não/não sei', () => {
  const s = regras({ ...base, passo: 'tipo', cenario: 'exame' }, 'não sei');
  assert.equal(s.conversa.tipo, 'Não sei');
});

test('telefone leva ao passo encaminhamento (documento de apoio) em todo cenário, com a pergunta do cenário', () => {
  for (const cenario of ['medicamento', 'consulta', 'exame']) {
    const a = regras({ ...base, passo: 'telefone', cenario }, '65 99999-0000');
    assert.equal(a.conversa.passo, 'encaminhamento', cenario);
  }
  const b = regras({ ...base, passo: 'telefone', cenario: 'exame' }, '65 99999-0000');
  assert.match(b.resposta, /pedido médico do exame/);
  assert.match(b.resposta, /decisão judicial/);
});

test('resumo dos demais cenários mostra Documento de apoio: anexado|pendente', () => {
  const c = { ...base, cenario: 'exame', tipo: 'Sim', municipio: 'Sinop', medicamento: 'RX', texto: 'x', nome: 'A' };
  const ir = (enc) => regras({ ...c, passo: 'telefone', encaminhamento: enc }, '65999990000');
  assert.match(ir('anexado').resposta, /Documento de apoio: anexado/);
  assert.match(ir('pendente').resposta, /Documento de apoio: pendente/);
  assert.doesNotMatch(ir('pendente').resposta, /Encaminhamento anexado/);
});

test('passo encaminhamento preserva conversa.encaminhamento', () => {
  const c = { ...base, passo: 'encaminhamento', cenario: 'consulta', encaminhamento: 'anexado' };
  assert.equal(regras(c, 'enviei').conversa.encaminhamento, 'anexado');
});

test('resumo da SES04 mostra Encaminhamento anexado: sim|pendente', () => {
  const c = { ...base, passo: 'resumo', cenario: 'consulta', tipo: 'Inicial', municipio: 'Sinop', medicamento: 'Cardiologia', texto: 'x', nome: 'A', telefone: 'whatsapp' };
  const r = (extra) => regras({ ...c, passo: 'telefone', ...extra }, '65 99999-0000');
  assert.ok(regras({ ...c, passo: 'nome' }, 'Ana').conversa);
  const ir = (enc) => regras({ ...c, passo: 'telefone', encaminhamento: enc }, '65999990000');
  assert.equal(ir('anexado').conversa.passo, 'resumo');
  assert.match(ir('anexado').resposta, /Encaminhamento anexado: sim/);
  assert.match(r({ encaminhamento: 'pendente' }).resposta, /Encaminhamento anexado: pendente/);
});

test('canvas: nós Trilha WF06 seguem acima dos irmãos e CS.PASSO.CPF segue no catálogo', () => {
  const y = (n) => wf.nodes.find((x) => x.name === n).position[1];
  assert.ok(y('Trilha WF06.REGRAS') < y('Aplicar regras'));
  assert.ok(y('Trilha WF06.FERRAMENTA') < y('Chamar ferramenta do NestJS'));
  const cat = JSON.parse(readFileSync(new URL('../catalogo-nos.json', import.meta.url), 'utf8'));
  for (const n of ['CS.PASSO.CPF', 'CS.PASSO.ENCAMINHAMENTO']) assert.ok(cat.nos.some((x) => x.no === n), n);
});
