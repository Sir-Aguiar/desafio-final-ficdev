from pathlib import Path
from typing import Callable

import psycopg

from ingestao.embeddings import gerar_embeddings
from ingestao.erros import ErroIngestao
from ingestao.extrair import extrair_blocos
from ingestao.fatiar import fatiar
from ingestao.job import preparar_job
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
    job_id = _job_id(bruto.get("jobId"))
    versao = bruto.get("versao") if isinstance(bruto.get("versao"), int) else None
    if job_id and _ja_encerrado(job_id, abrir):
        return _resultado(metadados.documento_id, metadados.modelo_embedding, caminho.name, 0, True)

    blocos, mime = extrair_blocos(caminho)
    fatias: list[str] = []
    origens: list[dict] = []
    for bloco in blocos:
        for fatia in fatiar(bloco.texto):
            fatias.append(fatia)
            origens.append(bloco.origem)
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
                origens,
                job_id,
                versao,
            )
    except ErroIngestao:
        raise
    except psycopg.Error as erro:
        raise ErroIngestao("Não foi possível gravar os trechos.") from erro

    return _resultado(metadados.documento_id, metadados.modelo_embedding, caminho.name, total, False)


def _ja_encerrado(job_id: str, abrir: Callable) -> bool:
    with abrir() as conexao:
        situacao = preparar_job(conexao, job_id)
        conexao.commit()
    return situacao in ("INDEXADO", "FALHOU")


def _job_id(valor: object) -> str | None:
    if not isinstance(valor, str) or not valor.strip():
        return None
    return valor.strip()


def _resultado(documento_id, modelo, nome, trechos, ignorado) -> dict:
    return {
        "documentoId": documento_id,
        "modeloEmbedding": modelo,
        "nomeArquivo": nome,
        "trechos": trechos,
        "ignorado": ignorado,
    }
