import asyncio
import json
import os
from pathlib import Path

from redis.asyncio import Redis
from redis.exceptions import RedisError

from ingestao.erros import ErroIngestao
from ingestao.job import registrar_falha
from ingestao.servico import ingerir

STREAM = "ingestao:documentos"
FALHAS = "ingestao:falhas"
GROUP = "workers"
CONSUMIDOR = "python-ingestao"
MAX_ENTREGAS = 5
OCIOSO_MS = 60_000
TRANSIENTES = {
    "Não foi possível gerar os embeddings.",
    "Não foi possível gravar os trechos.",
}


async def consumir_documentos(redis: Redis) -> None:
    while True:
        try:
            await garantir_grupo(redis, STREAM)
            for message_id, fields in await reivindicar(redis):
                await tratar(
                    redis,
                    message_id,
                    fields,
                    await entregas_da(redis, message_id),
                )
            lotes = await redis.xreadgroup(
                GROUP,
                CONSUMIDOR,
                {STREAM: ">"},
                count=10,
                block=1000,
            )
            if not lotes:
                continue
            for _, mensagens in lotes:
                for message_id, fields in mensagens:
                    await tratar(
                        redis,
                        message_id,
                        fields,
                        await entregas_da(redis, message_id),
                    )
        except (RedisError, TimeoutError, OSError):
            await asyncio.sleep(1)


async def tratar(
    redis: Redis,
    message_id: str,
    fields: dict,
    entregas: int,
    *,
    executar=ingerir,
    falhar_job=registrar_falha,
) -> None:
    bruto = decodificar(fields.get("dados"))
    original = fields.get("dados") or ""
    if not isinstance(bruto, dict):
        await falhar(redis, message_id, original, "A mensagem não é um objeto JSON.")
        return
    job_id = bruto.get("jobId") if isinstance(bruto.get("jobId"), str) else None
    if entregas >= MAX_ENTREGAS:
        await _registrar(falhar_job, job_id, "A indexação excedeu as tentativas.")
        await falhar(redis, message_id, original, "A indexação excedeu as tentativas.")
        return
    try:
        chave = bruto.get("chaveArquivo")
        if not isinstance(chave, str) or not chave.strip():
            raise ErroIngestao("Arquivo não encontrado.")
        caminho = caminho_seguro(chave)
        await asyncio.to_thread(executar, caminho, bruto)
    except ErroIngestao as erro:
        if str(erro) in TRANSIENTES:
            return
        await _registrar(falhar_job, job_id, str(erro))
        await falhar(redis, message_id, original, str(erro))
        return
    except Exception:
        return
    await redis.xack(STREAM, GROUP, message_id)


async def _registrar(falhar_job, job_id: str | None, motivo: str) -> None:
    if not job_id:
        return
    await asyncio.to_thread(falhar_job, job_id, motivo)


def caminho_seguro(chave: str) -> Path:
    if "\0" in chave:
        raise ErroIngestao("Arquivo não encontrado.")
    base = Path(os.environ.get("ACERVO_DIR", "")).resolve()
    destino = (base / chave).resolve()
    if destino == base or not str(destino).startswith(str(base) + os.sep):
        raise ErroIngestao("Arquivo não encontrado.")
    if not destino.is_file():
        raise ErroIngestao("Arquivo não encontrado.")
    return destino


async def garantir_grupo(redis: Redis, stream: str) -> None:
    try:
        await redis.xgroup_create(stream, GROUP, id="$", mkstream=True)
    except Exception as erro:
        if "BUSYGROUP" not in str(erro):
            raise


async def reivindicar(redis: Redis) -> list:
    try:
        resposta = await redis.xautoclaim(
            STREAM,
            GROUP,
            CONSUMIDOR,
            OCIOSO_MS,
            "0-0",
            count=10,
        )
    except Exception:
        return []
    if not resposta or len(resposta) < 2:
        return []
    return list(resposta[1] or [])


async def entregas_da(redis: Redis, message_id: str) -> int:
    try:
        faixa = await redis.xpending_range(STREAM, GROUP, message_id, message_id, 1)
    except Exception:
        return 1
    if not faixa:
        return 1
    item = faixa[0]
    if isinstance(item, dict):
        return int(item.get("times_delivered") or 1)
    return 1


async def falhar(redis: Redis, message_id: str, dados: str, motivo: str) -> None:
    await redis.xadd(
        FALHAS,
        {"dados": dados, "idOrigem": message_id, "motivo": motivo},
    )
    await redis.xack(STREAM, GROUP, message_id)


def decodificar(valor: object):
    if not isinstance(valor, str) or not valor:
        return None
    try:
        return json.loads(valor)
    except json.JSONDecodeError:
        return None
