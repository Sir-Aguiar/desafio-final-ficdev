import asyncio
import logging
from collections.abc import Awaitable, Callable

from redis.exceptions import RedisError

from fila.cliente import ClienteFila, interpretar
from fila.contrato import CAMPO_DADOS, MAX_ENTREGAS, Mensagem

logger = logging.getLogger("uvicorn.error")
Handler = Callable[[Mensagem], Awaitable[None]]


async def consumir(
    cliente: ClienteFila,
    stream: str,
    consumidor: str,
    handler: Handler,
) -> None:
    while True:
        try:
            await cliente.garantir_grupo(stream)
            await ciclo(cliente, stream, consumidor, handler)
        except RedisError:
            cliente.esquecer_grupos()
            logger.warning("Redis indisponível para o worker de ingestão.")
            await asyncio.sleep(1)
        except Exception:
            cliente.esquecer_grupos()
            logger.exception("Falha no worker de ingestão.")
            await asyncio.sleep(1)


async def ciclo(
    cliente: ClienteFila,
    stream: str,
    consumidor: str,
    handler: Handler,
) -> None:
    for message_id, campos in await cliente.reivindicar(stream, consumidor):
        await processar_mensagem(cliente, stream, message_id, campos, handler)
    for message_id, campos in await cliente.ler(stream, consumidor):
        await processar_mensagem(cliente, stream, message_id, campos, handler)


async def processar_mensagem(
    cliente: ClienteFila,
    stream: str,
    message_id: str,
    campos: dict[str, str],
    handler: Handler,
) -> None:
    mensagem = interpretar(message_id, campos)
    entregas = await cliente.entregas(stream, message_id)
    if mensagem is None or entregas >= MAX_ENTREGAS:
        await cliente.mover_para_falhas(stream, message_id, campos.get(CAMPO_DADOS, ""))
        return
    try:
        await handler(mensagem)
    except Exception:
        logger.exception("Falha ao tratar a mensagem %s.", message_id)
        return
    await cliente.confirmar(stream, message_id)
