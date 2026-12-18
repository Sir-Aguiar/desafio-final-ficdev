import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  caminhoCompleto, espessura, estadoNoPasso, formatarHora, intervaloMs, playerInicial,
  pocosDados, reduzirPlayer, resumirMacroetapas,
} from '../components/replay/fluxo.ts';

const p = (sequencia, no, macroetapa, extra = {}) => ({
  sequencia, naoRegistrado: false, ocorridoEm: '2026-12-10T14:00:00Z', duracaoMs: 100, no,
  noRemovido: false, macroetapa, decisao: null, ferramenta: null, motor: 'REGRA', resultado: 'OK',
  tentativa: null, codigoErro: null, fontes: [], modelo: null, tokensEntrada: null,
  tokensSaida: null, custo: null, ...extra,
});
const passos = [p(1, 'A', 'ENTRADA'), p(2, 'B', 'ROTEAMENTO'), p(3, 'B', 'ROTEAMENTO', { resultado: 'FALHA' }), p(4, 'C', 'COLETA')];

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
  const e = estadoNoPasso(passos, 3);
  assert.deepEqual([...e.ativos], ['C']);
  assert.ok(e.ligacoesAtivas.has('B>C'));
  assert.ok(e.ligacoesPercorridas.has('A>B'));
  assert.ok(!e.percorridos.has('Z'));
});

test('caminho completo conta vezes e ordem', () => {
  const c = caminhoCompleto(passos);
  assert.equal(c.nos.get('B').vezes, 2);
  assert.deepEqual(c.nos.get('B').ordem, [2, 3]);
  assert.equal(c.ligacoes.get('B>C'), 1);
});

test('resumo por macroetapa confere com passos', () => {
  const r = resumirMacroetapas(passos);
  const rot = r.find((m) => m.macroetapa === 'ROTEAMENTO');
  assert.equal(rot.passos, 2);
  assert.equal(rot.falhas, 1);
  assert.equal(rot.tempoMs, 200);
  assert.equal(r.find((m) => m.macroetapa === 'RESPOSTA').status, 'NAO_EXECUTADA');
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
