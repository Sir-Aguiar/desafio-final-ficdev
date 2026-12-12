import asyncio
import json
import logging
import os
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager, suppress

import psycopg
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from redis.asyncio import Redis
from redis.exceptions import RedisError, ResponseError

from fila.cliente import ClienteFila
from fila.contrato import CONSUMIDOR_INGESTAO, FILA_INGESTAO
from fila.worker import consumir
from workers.ingestao import registrar_recebimento

TEST_STREAM = "ingestao:teste"
GROUP = "workers"
CONSUMER = "python-local"
logger = logging.getLogger("uvicorn.error")


def abrir_redis(socket_timeout: float | None) -> Redis:
    return Redis.from_url(
        os.environ["REDIS_URL"],
        password=os.environ.get("REDIS_PASSWORD"),
        decode_responses=True,
        protocol=2,
        socket_connect_timeout=2,
        socket_timeout=socket_timeout,
    )


async def consume_test_events(redis: Redis) -> None:
    while True:
        try:
            try:
                await redis.xgroup_create(TEST_STREAM, GROUP, id="0", mkstream=True)
            except ResponseError as error:
                if not str(error).startswith("BUSYGROUP"):
                    raise

            cursor = "0"
            while True:
                batches = await redis.xreadgroup(
                    GROUP,
                    CONSUMER,
                    {TEST_STREAM: cursor},
                    count=10,
                    block=1000 if cursor == ">" else None,
                )
                if not batches or not batches[0][1]:
                    cursor = ">"
                    continue

                for _, messages in batches:
                    for message_id, fields in messages:
                        try:
                            data = json.loads(fields.get("dados", ""))
                        except (TypeError, ValueError):
                            data = None
                        if isinstance(data, dict):
                            logger.info("Evento de teste recebido: %s", message_id)
                        else:
                            logger.warning("Evento de teste inválido: %s", message_id)
                        await redis.xack(TEST_STREAM, GROUP, message_id)
        except RedisError:
            logger.warning("Redis indisponível para o worker de teste.")
            await asyncio.sleep(1)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    async with (
        abrir_redis(2) as health_redis,
        abrir_redis(None) as teste_redis,
        abrir_redis(None) as ingestao_redis,
    ):
        app.state.redis = health_redis
        workers = [
            asyncio.create_task(consume_test_events(teste_redis)),
            asyncio.create_task(
                consumir(
                    ClienteFila(ingestao_redis),
                    FILA_INGESTAO,
                    CONSUMIDOR_INGESTAO,
                    registrar_recebimento,
                )
            ),
        ]
        app.state.workers = workers
        try:
            yield
        finally:
            for worker in workers:
                worker.cancel()
            for worker in workers:
                with suppress(asyncio.CancelledError):
                    await worker


app = FastAPI(title="Saúde Integrada MT · Python", lifespan=lifespan)


@app.get("/health")
async def health(request: Request) -> JSONResponse:
    try:
        await request.app.state.redis.ping()
        async with await psycopg.AsyncConnection.connect(connect_timeout=2) as conn:
            await conn.execute("SELECT 1")
    except (RedisError, psycopg.Error):
        return JSONResponse({"status": "unavailable"}, status_code=503)

    if any(worker.done() for worker in request.app.state.workers):
        return JSONResponse({"status": "unavailable"}, status_code=503)
    return JSONResponse({"status": "ok"})
