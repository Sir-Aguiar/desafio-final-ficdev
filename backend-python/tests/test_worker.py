import json
import os
import tempfile
import unittest
from pathlib import Path

from ingestao.erros import ErroIngestao
from ingestao.worker import FALHAS, tratar


class RedisFalso:
    def __init__(self):
        self.confirmadas = []
        self.falhas = []

    async def xack(self, _stream, _group, message_id):
        self.confirmadas.append(message_id)

    async def xadd(self, stream, fields):
        self.falhas.append((stream, fields))
        return "9-0"


class WorkerTeste(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.diretorio = tempfile.TemporaryDirectory()
        self.anterior = os.environ.get("ACERVO_DIR")
        os.environ["ACERVO_DIR"] = self.diretorio.name
        self.arquivo = Path(self.diretorio.name) / "manual.txt"
        self.arquivo.write_text("texto", encoding="utf-8")

    def tearDown(self):
        if self.anterior is None:
            os.environ.pop("ACERVO_DIR", None)
        else:
            os.environ["ACERVO_DIR"] = self.anterior
        self.diretorio.cleanup()

    async def test_confirma_a_mensagem_indexada(self):
        redis = RedisFalso()
        chamadas = []

        def executar(caminho, bruto):
            chamadas.append((caminho.name, bruto["documentoId"]))
            return {"trechos": 1}

        await tratar(
            redis,
            "1-0",
            {"dados": json.dumps({"chaveArquivo": "manual.txt", "documentoId": "doc-1"})},
            1,
            executar=executar,
        )

        self.assertEqual(chamadas, [("manual.txt", "doc-1")])
        self.assertEqual(redis.confirmadas, ["1-0"])
        self.assertEqual(redis.falhas, [])

    async def test_envia_falha_permanente_para_a_fila_de_falhas(self):
        redis = RedisFalso()

        def executar(_caminho, _bruto):
            raise ErroIngestao("O arquivo não tem texto para indexar.")

        await tratar(
            redis,
            "2-0",
            {"dados": json.dumps({"chaveArquivo": "manual.txt"})},
            1,
            executar=executar,
        )

        self.assertEqual(redis.confirmadas, ["2-0"])
        self.assertEqual(redis.falhas[0][0], FALHAS)
        self.assertEqual(redis.falhas[0][1]["idOrigem"], "2-0")
        self.assertIn("texto", redis.falhas[0][1]["motivo"])

    async def test_falha_permanente_atualiza_o_job_sem_apagar_o_indice(self):
        redis = RedisFalso()
        avisos = []

        def executar(_caminho, _bruto):
            raise ErroIngestao("O arquivo não tem texto para indexar.")

        def falhar_job(job_id, motivo):
            avisos.append((job_id, motivo))

        await tratar(
            redis,
            "8-0",
            {
                "dados": json.dumps(
                    {"chaveArquivo": "manual.txt", "jobId": "job-1"}
                )
            },
            1,
            executar=executar,
            falhar_job=falhar_job,
        )

        self.assertEqual(avisos, [("job-1", "O arquivo não tem texto para indexar.")])
        self.assertEqual(redis.confirmadas, ["8-0"])

    async def test_nao_confirma_falha_transitoria(self):
        redis = RedisFalso()

        def executar(_caminho, _bruto):
            raise ErroIngestao("Não foi possível gerar os embeddings.")

        await tratar(
            redis,
            "3-0",
            {"dados": json.dumps({"chaveArquivo": "manual.txt"})},
            1,
            executar=executar,
        )

        self.assertEqual(redis.confirmadas, [])
        self.assertEqual(redis.falhas, [])

    async def test_esgota_as_tentativas_na_fila_de_falhas(self):
        redis = RedisFalso()
        chamado = False

        def executar(_caminho, _bruto):
            nonlocal chamado
            chamado = True

        await tratar(
            redis,
            "4-0",
            {"dados": json.dumps({"chaveArquivo": "manual.txt"})},
            5,
            executar=executar,
        )

        self.assertFalse(chamado)
        self.assertEqual(redis.confirmadas, ["4-0"])
        self.assertEqual(
            redis.falhas[0][1]["motivo"],
            "A indexação excedeu as tentativas.",
        )
