from pathlib import Path
from typing import Callable

import psycopg

from ingestao.embeddings import gerar_embeddings
from ingestao.erros import ErroIngestao
from ingestao.extrair import extrair
from ingestao.fatiar import fatiar
from ingestao.metadados import normalizar
from ingestao.persistir import conectar, gravar


def ingerir(
    caminho: Path,
    bruto: dict,
    *,
    embed: Callable[[list[str], str], list[list[float]]] = gerar_embeddings,
    abrir: Callable = conectar,
) -> dict:
    metadados = normalizar(bruto)
    texto, mime = extrair(caminho)
    fatias = fatiar(texto)
    if not fatias:
        raise ErroIngestao("O arquivo não tem texto para indexar.")

    vetores = embed(fatias, metadados.modelo_embedding)
    try:
        with abrir() as conexao:
            total = gravar(
                conexao,
                metadados,
                caminho.name,
                mime,
                fatias,
                vetores,
            )
    except ErroIngestao:
        raise
    except psycopg.Error as erro:
        raise ErroIngestao("Não foi possível gravar os trechos.") from erro

    return {
        "documentoId": metadados.documento_id,
        "modeloEmbedding": metadados.modelo_embedding,
        "nomeArquivo": caminho.name,
        "trechos": total,
    }
