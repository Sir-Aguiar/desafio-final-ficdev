import json

from redis.asyncio import Redis
from redis.exceptions import ResponseError

from fila.contrato import (
    BLOQUEIO_MS,
    CAMPO_DADOS,
    CAMPO_ID_ORIGEM,
    FILA_FALHAS,
    GRUPO,
    LOTE,
    OCIOSO_MS,
    Mensagem,
)


class ClienteFila:
    def __init__(self, redis: Redis) -> None:
        self.redis = redis
        self._grupos: set[str] = set()

    def esquecer_grupos(self) -> None:
        self._grupos.clear()

    async def garantir_grupo(self, stream: str) -> None:
        if stream in self._grupos:
            return
        try:
            await self.redis.xgroup_create(stream, GRUPO, id="$", mkstream=True)
        except ResponseError as error:
            if "BUSYGROUP" not in str(error):
                raise
        self._grupos.add(stream)

    async def reivindicar(
        self,
        stream: str,
        consumidor: str,
        min_idle_ms: int = OCIOSO_MS,
        count: int = LOTE,
    ) -> list[tuple[str, dict[str, str]]]:
        resposta = await self.redis.xautoclaim(
            stream,
            GRUPO,
            consumidor,
            min_idle_ms,
            start_id="0-0",
            count=count,
        )
        mensagens = (
            resposta[1]
            if isinstance(resposta, (list, tuple)) and len(resposta) > 1
            else []
        )
        return [_entrada(item) for item in mensagens]

    async def ler(
        self,
        stream: str,
        consumidor: str,
        count: int = LOTE,
        block_ms: int = BLOQUEIO_MS,
    ) -> list[tuple[str, dict[str, str]]]:
        lotes = await self.redis.xreadgroup(
            GRUPO,
            consumidor,
            {stream: ">"},
            count=count,
            block=block_ms,
        )
        if not lotes:
            return []
        entradas: list[tuple[str, dict[str, str]]] = []
        for _stream, mensagens in lotes:
            entradas.extend(_entrada(item) for item in mensagens)
        return entradas

    async def entregas(self, stream: str, message_id: str) -> int:
        pendentes = await self.redis.xpending_range(
            stream,
            GRUPO,
            message_id,
            message_id,
            1,
        )
        if not pendentes:
            return 1
        primeiro = pendentes[0]
        if isinstance(primeiro, dict):
            valor = primeiro.get("times_delivered", 1)
        else:
            valor = getattr(primeiro, "times_delivered", 1)
        if isinstance(valor, str) and valor.isdigit():
            valor = int(valor)
        return valor if isinstance(valor, int) and valor > 0 else 1

    async def confirmar(self, stream: str, *ids: str) -> None:
        if ids:
            await self.redis.xack(stream, GRUPO, *ids)

    async def mover_para_falhas(self, stream: str, message_id: str, dados: str) -> None:
        await self.garantir_grupo(FILA_FALHAS)
        await self.redis.xadd(
            FILA_FALHAS,
            {CAMPO_DADOS: dados, CAMPO_ID_ORIGEM: message_id},
        )
        await self.confirmar(stream, message_id)


def interpretar(message_id: str, campos: dict[str, str]) -> Mensagem | None:
    bruto = campos.get(CAMPO_DADOS)
    if not isinstance(bruto, str):
        return None
    try:
        valor = json.loads(bruto)
    except ValueError:
        return None
    if not isinstance(valor, dict):
        return None
    origem = campos.get(CAMPO_ID_ORIGEM)
    return Mensagem(
        id=message_id,
        dados=valor,
        id_origem=origem if isinstance(origem, str) else None,
    )


def _entrada(item: object) -> tuple[str, dict[str, str]]:
    if not isinstance(item, (list, tuple)) or len(item) < 2:
        raise ValueError("Resposta de stream inesperada.")
    message_id, campos = item[0], item[1]
    if not isinstance(message_id, str):
        raise ValueError("Resposta de stream inesperada.")
    return message_id, _campos(campos)


def _campos(campos: object) -> dict[str, str]:
    if isinstance(campos, dict):
        return {str(chave): valor for chave, valor in campos.items() if isinstance(valor, str)}
    if isinstance(campos, (list, tuple)):
        if campos and isinstance(campos[0], (list, tuple)):
            pares = campos
        else:
            pares = list(zip(campos[0::2], campos[1::2], strict=False))
        return {
            str(chave): valor
            for chave, valor in pares
            if isinstance(chave, str) and isinstance(valor, str)
        }
    return {}
