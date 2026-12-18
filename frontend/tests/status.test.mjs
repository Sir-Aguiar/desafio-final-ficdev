import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  contraste, estadosDeStatus, estiloDoEstado, triagemDeStatus,
} from '../components/gestor/status.ts';

const dez = ['RECEBIDO', 'EM_TRIAGEM', 'EM_ANALISE', 'AGUARDANDO_COMPLEMENTO', 'ERRO_PROCESSAMENTO',
  'EM_REVISAO', 'EM_CORRECAO', 'APROVADO', 'RESPONDIDO', 'ENCERRADO'];

test('cobre os 10 estados de Situacao com rótulo e ícone', () => {
  assert.deepEqual(Object.keys(estadosDeStatus).sort(), [...dez].sort());
  for (const e of dez) {
    assert.ok(estadosDeStatus[e].rotulo && estadosDeStatus[e].icone);
  }
});

test('todos os selos têm contraste AA (4,5:1)', () => {
  const todos = [...Object.values(estadosDeStatus), ...Object.values(triagemDeStatus)];
  for (const s of todos) assert.ok(contraste(s.fundo, s.texto) >= 4.5, s.rotulo);
});

test('mapeamento principal de cores e rótulos', () => {
  assert.equal(estiloDoEstado('RECEBIDO').rotulo, 'Recebida');
  assert.equal(estiloDoEstado('EM_ANALISE').fundo, '#fff4c2');
  assert.equal(estiloDoEstado('APROVADO').rotulo, 'Aprovada');
  assert.equal(estiloDoEstado('ENCERRADO').rotulo, 'Encerrada');
});

test('reprovada só quando em correção com situação Reprovado', () => {
  assert.equal(estiloDoEstado('EM_CORRECAO', 'Reprovado').rotulo, 'Reprovada');
  assert.equal(estiloDoEstado('EM_CORRECAO', 'Correção pedida').rotulo, 'Em correção');
});

test('estado desconhecido não quebra e triagem usa ícones distintos', () => {
  assert.equal(estiloDoEstado('XYZ').rotulo, 'Situação desconhecida');
  assert.notEqual(triagemDeStatus.VIAVEL.icone, triagemDeStatus.NAO_VIAVEL.icone);
});
