import uuid
from typing import Protocol

import psycopg
from psycopg.types.json import Jsonb

from ingestao.erros import ErroIngestao
from ingestao.metadados import Metadados
from ingestao.modelos import MODELOS

INSERT = """
INSERT INTO operacao."TrechoDocumento" (
    id, "documentoId", indice, conteudo, "modeloEmbedding",
    "embeddingPequeno", "embeddingGrande",
    titulo, tipo, "servicoId", descricao, autor,
    "inicioVigencia", "fimVigencia", tags,
    "nomeArquivo", "mimeType", metadados
) VALUES (
    %s, %s, %s, %s, %s,
    %s::public.vector, %s::public.halfvec,
    %s, %s, %s, %s, %s,
    %s, %s, %s::text[],
    %s, %s, %s
)
"""

DELETE = 'DELETE FROM operacao."TrechoDocumento" WHERE "documentoId" = %s'


class Cursor(Protocol):
    def executemany(self, consulta: str, linhas: list[tuple]): ...

    def __enter__(self): ...

    def __exit__(self, *args): ...


class Gravador(Protocol):
    def transaction(self): ...

    def execute(self, consulta: str, params: tuple | None = None): ...

    def cursor(self) -> Cursor: ...


def conectar() -> psycopg.Connection:
    try:
        return psycopg.connect("", connect_timeout=5)
    except psycopg.Error as erro:
        raise ErroIngestao("Não foi possível gravar os trechos.") from erro


def gravar(
    conexao: Gravador,
    metadados: Metadados,
    nome_arquivo: str,
    mime: str,
    fatias: list[str],
    vetores: list[list[float]],
) -> int:
    linhas = montar_linhas(metadados, nome_arquivo, mime, fatias, vetores)
    with conexao.transaction():
        if metadados.documento_id:
            # Reentregas concorrentes substituem uma versão por vez.
            conexao.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (metadados.documento_id,))
            conexao.execute(DELETE, (metadados.documento_id,))
        with conexao.cursor() as cursor:
            cursor.executemany(INSERT, linhas)
    return len(linhas)


def _tags(tags: list[str]) -> str:
    def citar(item: str) -> str:
        return '"' + item.replace("\\", "\\\\").replace('"', '\\"') + '"'

    return "{" + ",".join(citar(tag) for tag in tags) + "}"


def montar_linhas(
    metadados: Metadados,
    nome_arquivo: str,
    mime: str,
    fatias: list[str],
    vetores: list[list[float]],
) -> list[tuple]:
    if len(fatias) != len(vetores):
        raise ErroIngestao("A resposta de embedding não cobre todos os trechos.")

    dimensao = MODELOS[metadados.modelo_embedding]
    pequeno = metadados.modelo_embedding == "text-embedding-3-small"
    linhas = []
    for indice, (fatia, vetor) in enumerate(zip(fatias, vetores, strict=True)):
        if len(vetor) != dimensao:
            raise ErroIngestao("A resposta de embedding veio em dimensão inesperada.")
        literal = "[" + ",".join(format(valor, ".8f") for valor in vetor) + "]"
        linhas.append(
            (
                str(uuid.uuid4()),
                metadados.documento_id,
                indice,
                fatia,
                metadados.modelo_embedding,
                literal if pequeno else None,
                None if pequeno else literal,
                metadados.titulo,
                metadados.tipo,
                metadados.servico_id,
                metadados.descricao,
                metadados.autor,
                metadados.inicio_vigencia,
                metadados.fim_vigencia,
                _tags(metadados.tags),
                nome_arquivo,
                mime,
                Jsonb(metadados.origem),
            )
        )
    return linhas
