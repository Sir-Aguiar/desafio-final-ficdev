import assert from 'node:assert/strict';
import { test } from 'node:test';
import { corpoDaDecisao } from '../app/(acesso_gestor)/manifestacoes/decisao.ts';

for (const resultadoTriagem of ['VIAVEL', 'NAO_VIAVEL']) {
  test(`preserva a escolha ${resultadoTriagem} ao liberar resposta`, () => {
    const corpo = corpoDaDecisao({ versao: 3, fluxo: 'solicitacao' }, {
      decisao: 'APROVADA', texto: 'Resposta revisada',
      resultadoTriagem, justificativa: 'Motivo interno',
    });
    assert.equal(corpo.resultadoTriagem, resultadoTriagem);
    assert.equal(corpo.versao, 3);
    assert.equal('veredito' in corpo, false);
  });
}
test('manifestação mantém decisão sem viabilidade', () => {
  const corpo = corpoDaDecisao({ versao: 1, fluxo: 'manifestacao' }, {
    decisao: 'REPROVADA', texto: '', justificativa: 'Motivo',
  });
  assert.equal(corpo.decisao, 'REPROVADA');
  assert.equal('resultadoTriagem' in corpo, false);
});
