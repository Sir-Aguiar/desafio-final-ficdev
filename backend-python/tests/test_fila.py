import asyncio

from redis.exceptions import ResponseError

from fila.cliente import ClienteFila, interpretar
from fila.contrato import FILA_FALHAS, FILA_INGESTAO, GRUPO
from fila.worker import ciclo, processar_mensagem


class RedisFalso:
    def __init__(self) -> None:
        self.acks: list[tuple[str, str, tuple[str, ...]]] = []
        self.falhas: list[tuple[str, dict[str, str]]] = []
        self.grupos: list[str] = []
        self.pending: dict[str, list[dict[str, int]]] = {}
        self.autoclaim: list[tuple[str, dict[str, str]]] = []
        self.leituras: list[list[object]] = []
        self.grupo_existe = False

    async def xgroup_create(
        self,
        name: str,
        groupname: str,
        id: str = "$",
        mkstream: bool = False,
    ) -> None:
        if self.grupo_existe:
            raise ResponseError("BUSYGROUP Consumer Group name already exists")
        self.grupos.append(name)

    async def xpending_range(
        self,
        name: str,
        groupname: str,
        min: str,
        max: str,
        count: int,
    ) -> list[dict[str, int]]:
        return self.pending.get(min, [{"times_delivered": 1}])

    async def xack(self, name: str, groupname: str, *ids: str) -> int:
        self.acks.append((name, groupname, ids))
        return len(ids)

    async def xadd(self, name: str, fields: dict[str, str]) -> str:
        self.falhas.append((name, fields))
        return "9-0"

    async def xautoclaim(
        self,
        name: str,
        groupname: str,
        consumername: str,
        min_idle_time: int,
        start_id: str = "0-0",
        count: int | None = None,
    ) -> tuple[str, list[tuple[str, dict[str, str]]], list[str]]:
        mensagens = list(self.autoclaim)
        self.autoclaim.clear()
        return ("0-0", mensagens, [])

    async def xreadgroup(
        self,
        groupname: str,
        consumername: str,
        streams: dict[str, str],
        count: int | None = None,
        block: int | None = None,
    ) -> list[list[object]]:
        lotes = list(self.leituras)
        self.leituras.clear()
        return lotes


def test_interpreta_o_campo_dados() -> None:
    mensagem = interpretar("1-0", {"dados": '{"documentoId": "abc"}'})

    assert mensagem is not None
    assert mensagem.dados == {"documentoId": "abc"}
    assert interpretar("2-0", {"dados": "[1]"}) is None


def test_confirma_a_mensagem_lida() -> None:
    async def cenario() -> None:
        redis = RedisFalso()
        cliente = ClienteFila(redis)  # type: ignore[arg-type]
        recebidas: list[str] = []

        async def handler(mensagem) -> None:
            recebidas.append(str(mensagem.dados["documentoId"]))

        redis.leituras = [
            [FILA_INGESTAO, [("1-0", {"dados": '{"documentoId": "abc"}'})]]
        ]
        await ciclo(cliente, FILA_INGESTAO, "python-ingestao", handler)

        assert recebidas == ["abc"]
        assert redis.acks == [(FILA_INGESTAO, GRUPO, ("1-0",))]
        assert redis.falhas == []

    asyncio.run(cenario())


def test_reivindica_mensagem_ociosa_e_confirma() -> None:
    async def cenario() -> None:
        redis = RedisFalso()
        cliente = ClienteFila(redis)  # type: ignore[arg-type]
        recebidas: list[str] = []

        async def handler(mensagem) -> None:
            recebidas.append(mensagem.id)

        redis.autoclaim = [("2-0", {"dados": '{"documentoId": "xyz"}'})]
        await ciclo(cliente, FILA_INGESTAO, "python-ingestao", handler)

        assert recebidas == ["2-0"]
        assert redis.acks == [(FILA_INGESTAO, GRUPO, ("2-0",))]

    asyncio.run(cenario())


def test_payload_invalido_vai_para_falhas() -> None:
    async def cenario() -> None:
        redis = RedisFalso()
        cliente = ClienteFila(redis)  # type: ignore[arg-type]
        chamadas = 0

        async def handler(mensagem) -> None:
            nonlocal chamadas
            chamadas += 1

        await processar_mensagem(
            cliente,
            FILA_INGESTAO,
            "3-0",
            {"dados": "nao-json"},
            handler,
        )

        assert chamadas == 0
        assert redis.falhas == [
            (FILA_FALHAS, {"dados": "nao-json", "idOrigem": "3-0"})
        ]
        assert redis.acks == [(FILA_INGESTAO, GRUPO, ("3-0",))]
        assert redis.grupos == [FILA_FALHAS]

    asyncio.run(cenario())


def test_quinta_entrega_vai_para_falhas() -> None:
    async def cenario() -> None:
        redis = RedisFalso()
        redis.pending["4-0"] = [{"times_delivered": 5}]
        cliente = ClienteFila(redis)  # type: ignore[arg-type]
        chamadas = 0

        async def handler(mensagem) -> None:
            nonlocal chamadas
            chamadas += 1

        await processar_mensagem(
            cliente,
            FILA_INGESTAO,
            "4-0",
            {"dados": '{"documentoId": "abc"}'},
            handler,
        )

        assert chamadas == 0
        assert redis.falhas[0][0] == FILA_FALHAS
        assert redis.falhas[0][1]["idOrigem"] == "4-0"
        assert redis.acks == [(FILA_INGESTAO, GRUPO, ("4-0",))]

    asyncio.run(cenario())


def test_grupo_que_ja_existe_nao_interrompe() -> None:
    async def cenario() -> None:
        redis = RedisFalso()
        redis.grupo_existe = True
        cliente = ClienteFila(redis)  # type: ignore[arg-type]

        await cliente.garantir_grupo(FILA_INGESTAO)

        assert FILA_INGESTAO in cliente._grupos

    asyncio.run(cenario())
