// Run only inside an isolated stack, piping this file to node --input-type=module.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './dist/app.module.js';
import { ItemService } from './dist/modules/item/item.service.js';

assert.equal(process.env.VALIDAR_ENTREGA_LOCAL, '1', 'Use somente a stack descartavel');
const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
try {
  const base = 'http://127.0.0.1:3000';
  async function pedir(path, body, credencial, status = 200, method = body ? 'POST' : 'GET') {
    const r = await fetch(base + path, {
      method,
      headers: { ...(credencial ? { Authorization: `Bearer ${credencial}` } : {}),
        ...(body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : {}) },
      body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
    });
    assert.equal(r.status, status, `${method} ${path}: ${r.status}`);
    return r.status === 204 ? null : r.json();
  }
  await pedir('/painel/itens', undefined, undefined, 401);
  const { accessToken } = await pedir('/auth/login', { email: 'ana@ses.mt.gov.br', senha: 'senha-local' });
  assert.ok(accessToken);
  const contas = await pedir('/user', undefined, accessToken);
  assert.ok(contas.data.length);
  assert.ok(!JSON.stringify(contas).includes('senhaHash'));
  const itens = app.get(ItemService);
  for (const cenario of ['medicamento', 'consulta', 'exame', 'tfd', 'transplante']) {
    const dados = { operacaoId: randomUUID(), sessaoRef: randomUUID(), fluxo: 'solicitacao', cenario,
      tipo: cenario === 'medicamento' ? 'Inicial' : 'Sim', municipio: 'Sinop', relato: 'Caso ficticio de homologacao',
      medicamento: 'Dado sintetico', contatoNome: 'Pessoa Ficticia', contatoTelefone: '65999990000' };
    const protocolo = await itens.registrar(dados);
    assert.equal(await itens.registrar(dados), protocolo);
    const lista = await pedir(`/painel/itens?protocolo=${protocolo}`, undefined, accessToken);
    assert.equal(lista.total, 1);
    const id = lista.data[0].id;
    await pedir(`/painel/itens/${id}/decisao`, { versao: 1, decisao: 'APROVADA', texto: 'Resposta negativa validada', resultadoTriagem: 'NAO_VIAVEL' }, accessToken, 422);
    const decidido = await pedir(`/painel/itens/${id}/decisao`, { versao: 1, decisao: 'APROVADA', texto: 'Resposta negativa validada', resultadoTriagem: 'NAO_VIAVEL', justificativa: 'Justificativa interna ficticia' }, accessToken);
    assert.equal(decidido.resultadoTriagem, 'NAO_VIAVEL');
    const consulta = await pedir('/chatbot/ferramentas/consultar', { sessao: dados.sessaoRef, protocolo }, process.env.CHATBOT_API_TOKEN);
    assert.ok(consulta.mensagem.includes('Não viável'));
    for (const privado of [dados.contatoNome, dados.contatoTelefone, 'Justificativa interna ficticia']) assert.ok(!consulta.mensagem.includes(privado));
  }
  const servicos = await pedir('/catalogo/servicos?limit=100', undefined, accessToken);
  const servico = servicos.data.find(s => s.codigo === 'SES04');
  assert.ok(servico);
  const form = new FormData();
  form.set('titulo', 'Manual ficticio de homologacao');
  form.set('tipo', 'MANUAL');
  form.set('servico', servico.id);
  form.set('modelo', 'text-embedding-3-small');
  form.set('arquivo', new Blob(['Orientacao administrativa ficticia para consultas.'], { type: 'text/plain' }), 'manual.txt');
  const documento = await pedir('/acervo/documentos', form, accessToken, 201);
  for (let tentativa = 0; ; tentativa++) {
    const estado = await pedir(`/acervo/documentos/${documento.id}`, undefined, accessToken);
    if (estado.indexado) break;
    assert.ok(tentativa < 45, 'Worker nao indexou em 90 segundos');
    await new Promise(r => setTimeout(r, 2000));
  }
  const consulta = await pedir('/chatbot/ferramentas/buscar-trechos', { pergunta: 'Orientacao ficticia', servicoCodigo: 'SES04' }, process.env.CHATBOT_API_TOKEN);
  assert.ok(consulta.trechos.some(t => t.documentoId === documento.id));
  await pedir(`/acervo/documentos/${documento.id}/reindexar`, {}, accessToken, 202);
  await pedir(`/acervo/documentos/${documento.id}`, { ativo: false }, accessToken, 200, 'PATCH');
  const desativada = await pedir('/chatbot/ferramentas/buscar-trechos', { pergunta: 'Orientacao ficticia', servicoCodigo: 'SES04' }, process.env.CHATBOT_API_TOKEN);
  assert.ok(!desativada.trechos.some(t => t.documentoId === documento.id));
  await pedir(`/acervo/documentos/${documento.id}/reindexar`, {}, accessToken, 422);
  const auditoria = await pedir('/painel/auditoria?etapa=CONSULTA_ACERVO&limit=100', undefined, accessToken);
  assert.ok(auditoria.registros.some(e => e.fontes.length));
  console.log('Runtime aprovado: login, usuarios, cinco cenarios negativos, consulta protegida, upload, Redis/worker, RAG, reindexacao, desativacao e auditoria.');
} finally {
  await app.close();
}
