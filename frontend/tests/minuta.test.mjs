import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  LIMITE_MINUTA, contarCaracteres, fraseConfere, normalizarFrase, sanitizarHtml,
} from '../components/gestor/minuta-util.ts';

test('frase ignora caixa, acentos e espaços', () => {
  assert.equal(normalizarFrase('  Confirmo   APTIDAO '), 'confirmo aptidao');
  assert.ok(fraseConfere('Confirmo APTIDAO ', 'VIAVEL'));
  assert.ok(fraseConfere('confirmo inaptidão', 'NAO_VIAVEL'));
});

test('frases erradas são recusadas', () => {
  assert.ok(!fraseConfere('confirmo inaptidão', 'VIAVEL'));
  assert.ok(!fraseConfere('confirmo aptidão', 'NAO_VIAVEL'));
  for (const f of ['Confirmo a aptidão', 'confirmo apto', 'confirmo', '']) {
    assert.ok(!fraseConfere(f, 'VIAVEL'), f);
  }
});

test('contagem ignora marcadores e entidades', () => {
  assert.equal(contarCaracteres('<p><strong>Olá</strong> mundo</p>'), 9);
  assert.equal(contarCaracteres('<p>a&amp;b</p>'), 3);
  assert.equal(contarCaracteres(''), 0);
  assert.ok(contarCaracteres('<p>' + 'a'.repeat(LIMITE_MINUTA + 1) + '</p>') > LIMITE_MINUTA);
});

test('sanitização remove script, atributos e eventos', () => {
  const r = sanitizarHtml('<p onclick="x()" style="color:red">Oi<script>alert(1)</script></p><img src=x onerror=alert(1)>');
  assert.equal(r, '<p>Oi</p>');
});

test('sanitização mapeia marcadores do Word e e-mail', () => {
  assert.equal(sanitizarHtml('<h1>T</h1><h4>S</h4><b>n</b><i>i</i><div>d</div>'), '<h2>T</h2><h3>S</h3><strong>n</strong><em>i</em><p>d</p>');
  assert.equal(
    sanitizarHtml('<ul class="x"><li><span style="a">um</span></li></ul><table><tr><td>c</td></tr></table>'),
    '<ul><li>um</li></ul>c',
  );
  assert.equal(sanitizarHtml('<!-- c --><style>p{}</style>texto'), 'texto');
});

test('sanitização reescapa sinais soltos e link javascript', () => {
  assert.equal(sanitizarHtml('1 < 2 e <a href="javascript:x">link</a>'), '1 &lt; 2 e link');
  assert.equal(sanitizarHtml('<p>a &amp; b</p>'), '<p>a &amp; b</p>');
});
