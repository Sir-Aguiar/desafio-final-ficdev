import asyncio
import json
import logging
import time

from redis.asyncio import Redis
from redis.exceptions import RedisError

from midia.processar import (
    processar,
    proximo_em_segundo_plano,
    proximo_pendente,
    retomar_segundo_plano,
)

STREAM = "anexos:processar"
GRUPO = "workers"
CONSUMIDOR = "python-anexos"
MAX_ENTREGAS = 5
OCIOSO_MS = 60_000
VARREDURA_S = 30

logger = logging.getLogger("uvicorn.error")


def anexo_da_mensagem(fields: dict) -> str | None:
    try:
        bruto = json.loads(fields.get("dados") or "")
    except (TypeError, ValueError):
        return None
    anexo = bruto.get("anexoId") if isinstance(bruto, dict) else None
    return anexo if isinstance(anexo, str) and anexo else None


async def tratar(redis: Redis, message_id: str, fields: dict, entregas: int, *, executar=processar) -> None:
    anexo_id = anexo_da_mensagem(fields)
    if anexo_id and entregas < MAX_ENTREGAS:
        try:
            # Uma tarefa pesada por vez: o consumidor é único e espera cada uma terminar.
            await asyncio.to_thread(executar, anexo_id)
        except Exception as erro:  # noqa: BLE001 - banco fora: tenta de novo na reentrega
            logger.warning("Anexo %s não concluído (%s).", anexo_id, type(erro).__name__)
            return
    await redis.xack(STREAM, GRUPO, message_id)


async def entregas_da(redis: Redis, message_id: str) -> int:
    try:
        faixa = await redis.xpending_range(STREAM, GRUPO, message_id, message_id, 1)
    except Exception:  # noqa: BLE001
        return 1
    item = faixa[0] if faixa else None
    return int(item.get("times_delivered") or 1) if isinstance(item, dict) else 1


async def varrer(*, executar=processar, pendente=proximo_pendente, fundo=proximo_em_segundo_plano) -> None:
    """Fila vazia: recupera o que ficou sem mensagem e refaz vídeos que estouraram o prazo."""
    anexo_id = await asyncio.to_thread(pendente)
    if anexo_id:
        await asyncio.to_thread(executar, anexo_id)
        return
    anexo_id = await asyncio.to_thread(fundo)
    if anexo_id:
        await asyncio.to_thread(lambda: executar(anexo_id, segundo_plano=True))


async def consumir_anexos(redis: Redis, *, retomar=retomar_segundo_plano) -> None:
    ultima_varredura = 0.0
    retomado = False
    while True:
        try:
            if not retomado:
                await asyncio.to_thread(retomar)
                retomado = True
            try:
                await redis.xgroup_create(STREAM, GRUPO, id="0", mkstream=True)
            except Exception as erro:
                if "BUSYGROUP" not in str(erro):
                    raise
            lotes = await redis.xautoclaim(STREAM, GRUPO, CONSUMIDOR, OCIOSO_MS, "0-0", count=1)
            mensagens = list(lotes[1] or []) if lotes and len(lotes) >= 2 else []
            if not mensagens:
                lidas = await redis.xreadgroup(GRUPO, CONSUMIDOR, {STREAM: ">"}, count=1, block=1000)
                mensagens = [m for _, itens in lidas or [] for m in itens]
            for message_id, fields in mensagens:
                await tratar(redis, message_id, fields, await entregas_da(redis, message_id))
            if not mensagens and time.monotonic() - ultima_varredura > VARREDURA_S:
                ultima_varredura = time.monotonic()
                await varrer()
        except (RedisError, TimeoutError, OSError):
            await asyncio.sleep(1)
        except Exception as erro:  # noqa: BLE001 - o consumidor não pode morrer
            logger.warning("Falha no consumidor de anexos (%s).", type(erro).__name__)
            await asyncio.sleep(5)
