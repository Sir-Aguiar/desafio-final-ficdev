import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  caminhoCompleto, espessura, estadoNoPasso, formatarHora, intervaloMs, playerInicial,
  pocosDados, reduzirPlayer, posicionarNos,
} from '../components/replay/fluxo.ts';

const p = (sequencia, no, macroetapa, extra = {}) => ({
  tipo: 'PASSO', sequencia, ocorridoEm: '2026-12-10T14:00:00Z', duracaoMs: 100, no,
  noRemovido: false, macroetapa, resultado: 'CONCLUIDA', ...extra,
});
const passos = [p(1, 'A', 'ENTRADA_CONSENTIMENTO'), p(2, 'B', 'ROTEAMENTO'), p(3, 'B', 'ROTEAMENTO', { resultado: 'FALHOU' }),
  { tipo: 'NAO_REGISTRADO', sequencia: 4 }, p(5, 'C', 'COLETA_DADOS')];

test('player inicia pausado e respeita loop', () => {
  let s = playerInicial(3);
  assert.equal(s.tocando, false);
  s = reduzirPlayer(s, { tipo: 'tocar' });
  s = reduzirPlayer(reduzirPlayer(s, { tipo: 'tick' }), { tipo: 'tick' });
  assert.equal(s.indice, 2);
  assert.equal(reduzirPlayer(s, { tipo: 'tick' }).tocando, false);
  const l = reduzirPlayer(s, { tipo: 'loop', ligado: true });
  const v = reduzirPlayer(l, { tipo: 'tick' });
  assert.equal(v.indice, 0);
  assert.equal(v.tocando, true);
});

test('navegação limitada e velocidade', () => {
  let s = playerInicial(2);
  s = reduzirPlayer(s, { tipo: 'anterior' });
  assert.equal(s.indice, 0);
  s = reduzirPlayer(reduzirPlayer(s, { tipo: 'proximo' }), { tipo: 'proximo' });
  assert.equal(s.indice, 1);
  assert.equal(intervaloMs(2), 750);
});

test('estado no passo acende nó e ligação atuais', () => {
  const e = estadoNoPasso(passos, 4);
  assert.deepEqual([...e.ativos], ['C']);
  assert.ok(!e.ligacoesAtivas.has('B>C'), 'lacuna quebra a ligação');
  const e2 = estadoNoPasso(passos, 1);
  assert.ok(e2.ligacoesAtivas.has('A>B'));
  assert.ok(e.ligacoesPercorridas.has('A>B'));
  assert.ok(!e.percorridos.has('Z'));
});

test('caminho completo conta vezes e ordem', () => {
  const c = caminhoCompleto(passos);
  assert.equal(c.nos.get('B').vezes, 2);
  assert.deepEqual(c.nos.get('B').ordem, [2, 3]);
  assert.equal(c.ligacoes.get('A>B'), 1);
});

test('layout filtra nó exclusivo de outro canal', () => {
  const cat = { versao: '1', ligacoes: [], nos: [
    { no: 'X', macroetapa: 'RESPOSTA', canal: null }, { no: 'W', macroetapa: 'RESPOSTA', canal: 'WHATSAPP' }] };
  assert.equal(posicionarNos(cat, 'WEB').posicoes.size, 1);
  assert.equal(posicionarNos(cat, 'WHATSAPP').posicoes.size, 2);
});

test('mapa: poucos dados e espessura', () => {
  assert.equal(pocosDados(4), true);
  assert.equal(pocosDados(5), false);
  assert.equal(espessura(10, 10), 8);
  assert.equal(espessura(0, 10), 1);
});

test('horário em America/Cuiaba', () => {
  assert.match(formatarHora('2026-12-10T14:00:00Z'), /10\/12\/2026,? 10:00:00/);
});
