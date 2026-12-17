"""Explicit test against the isolated stack; not part of unit discovery."""
import os
from concurrent.futures import ThreadPoolExecutor

import psycopg
from ingestao.metadados import normalizar
from ingestao.persistir import conectar, gravar


if os.environ.get('VALIDAR_ENTREGA_LOCAL') != '1':
    raise SystemExit('Use somente a stack descartavel')

with conectar() as conn:
    row = conn.execute('SELECT "documentoId", "servicoId" FROM operacao."TrechoDocumento" WHERE titulo = %s LIMIT 1', ('Manual ficticio de homologacao',)).fetchone()
    assert row, 'Execute entrega.runtime.mjs primeiro'
    documento_id, servico_id = row

bruto = {'documentoId': str(documento_id), 'servicoId': str(servico_id), 'titulo': 'Manual ficticio de homologacao', 'tipo': 'MANUAL', 'modeloEmbedding': 'text-embedding-3-small'}
vetor = [[1.0] + [0.0] * 1535]
with conectar() as conn:
    gravar(conn, normalizar(bruto), 'manual.txt', 'text/plain', ['Versao preservada'], vetor)
    try:
        gravar(conn, normalizar(bruto), 'manual.txt', 'text/plain', [None], vetor)
        raise AssertionError('Insercao sem conteudo deveria falhar')
    except psycopg.errors.NotNullViolation:
        pass
    assert conn.execute('SELECT conteudo FROM operacao."TrechoDocumento" WHERE "documentoId" = %s', (documento_id,)).fetchall() == [('Versao preservada',)]


def substituir(texto):
    with conectar() as conn:
        gravar(conn, normalizar(bruto), 'manual.txt', 'text/plain', [texto], vetor)


with ThreadPoolExecutor(max_workers=2) as pool:
    list(pool.map(substituir, ['Versao A', 'Versao B']))
with conectar() as conn:
    rows = conn.execute('SELECT conteudo FROM operacao."TrechoDocumento" WHERE "documentoId" = %s', (documento_id,)).fetchall()
    assert len(rows) == 1 and rows[0][0] in ('Versao A', 'Versao B'), rows
print('Persistencia real aprovada: rollback preserva indice anterior e reindexacoes concorrentes mantem uma versao completa.')
