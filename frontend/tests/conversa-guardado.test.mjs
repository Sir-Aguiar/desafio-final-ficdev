import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CHAVE, INATIVIDADE_MS, expirou, gravar, ler, limpar,
} from '../app/(acesso_cidadao)/atendimento/conversa/guardado.ts';

function armazenamento() {
  const dados = new Map();
  return {
    getItem: (c) => dados.get(c) ?? null,
    setItem: (c, v) => dados.set(c, v),
    removeItem: (c) => dados.delete(c),
  };
}
const exemplo = {
  sessao: '6f1c1f5e-3c8b-4d57-9a53-0a7a3d0f9e11',
  mensagens: [{ id: 'm1', autor: 'cidadao', texto: 'oi' }],
  ultimaEm: 1000,
};

test('guarda e lê a conversa da aba', () => {
  const s = armazenamento();
  gravar(s, exemplo);
  assert.deepEqual(ler(s), exemplo);
  limpar(s);
  assert.equal(ler(s), null);
});

test('ignora conteúdo corrompido ou fora do formato', () => {
  const s = armazenamento();
  s.setItem(CHAVE, '{nao e json');
  assert.equal(ler(s), null);
  s.setItem(CHAVE, JSON.stringify({ ...exemplo, mensagens: [{ id: 1 }] }));
  assert.equal(ler(s), null);
});

test('a conversa vence depois de 10 minutos sem resposta', () => {
  assert.equal(expirou(exemplo, 1000 + INATIVIDADE_MS), false);
  assert.equal(expirou(exemplo, 1001 + INATIVIDADE_MS), true);
});
