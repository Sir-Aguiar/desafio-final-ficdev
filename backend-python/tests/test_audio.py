import os
import threading
import time
import unittest
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

import audio
from midia import ferramentas
from midia.ferramentas import ErroMidia, TempoEsgotado

AUTORIZACAO = {"Authorization": "Bearer token-ficticio"}
CORPO = b"OggS" + b"\0" * 64


def cliente() -> TestClient:
    app = FastAPI()
    app.include_router(audio.router)
    return TestClient(app)


@mock.patch.dict(os.environ, {"CHATBOT_API_TOKEN": "token-ficticio"})
class RotasDeAudio(unittest.TestCase):
    def test_sem_token_nega(self):
        self.assertEqual(cliente().post("/audio/transcrever", content=CORPO).status_code, 401)
        errado = {"Authorization": "Bearer outro"}
        self.assertEqual(cliente().post("/audio/duracao", content=CORPO, headers=errado).status_code, 401)

    def test_transcreve_e_apaga_o_arquivo(self):
        vistos = []

        def transcrever(caminho, prazo):
            vistos.append(caminho)
            self.assertTrue(caminho.exists())
            return "preciso de uma consulta"

        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 12.0), mock.patch.object(
            ferramentas, "transcrever", transcrever
        ):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual(r.json(), {"texto": "preciso de uma consulta"})
        self.assertFalse(vistos[0].exists())

    def test_duracao_sem_transcrever(self):
        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 42.5), mock.patch.object(
            ferramentas, "transcrever", lambda c, p: self.fail("não transcreve")
        ):
            r = cliente().post("/audio/duracao", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual(r.json(), {"segundos": 42.5})

    def test_duracao_de_midia_nao_exige_audio(self):
        vistos = []

        def duracao(caminho, prazo, exigir_audio=True):
            vistos.append(exigir_audio)
            return 12.0

        with mock.patch.object(ferramentas, "duracao", duracao):
            r = cliente().post("/midia/duracao", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual((r.json(), vistos), ({"segundos": 12.0}, [False]))

    def test_mais_de_5_minutos(self):
        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 301.0):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual((r.status_code, r.json()), (422, {"codigo": "LONGO"}))

    def test_exatamente_5_minutos_passa(self):
        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 300.0), mock.patch.object(
            ferramentas, "transcrever", lambda c, p: "ok"
        ):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual(r.status_code, 200)

    def test_mais_de_50_mb(self):
        with mock.patch.object(audio, "LIMITE_BYTES", 10):
            r = cliente().post("/audio/transcrever", content=b"x" * 11, headers=AUTORIZACAO)
        self.assertEqual((r.status_code, r.json()), (413, {"codigo": "GRANDE"}))

    def test_corpo_vazio_e_arquivo_invalido(self):
        self.assertEqual(cliente().post("/audio/transcrever", content=b"", headers=AUTORIZACAO).status_code, 422)

        def invalido(c, p, e=True):
            raise ErroMidia("ARQUIVO_INVALIDO")

        with mock.patch.object(ferramentas, "duracao", invalido):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual((r.status_code, r.json()), (422, {"codigo": "ARQUIVO_INVALIDO"}))

    def test_tempo_esgotado(self):
        def estourar(c, p):
            raise TempoEsgotado()

        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 5.0), mock.patch.object(
            ferramentas, "transcrever", estourar
        ):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual((r.status_code, r.json()), (504, {"codigo": "TEMPO_ESGOTADO"}))

    def test_fila_cheia_recusa(self):
        with mock.patch.object(audio, "_em_fila", audio.MAX_FILA):
            r = cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual((r.status_code, r.json()), (503, {"codigo": "OCUPADO"}))
        self.assertEqual(audio._em_fila, 0)

    def test_contador_volta_a_zero_apos_falha(self):
        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: 1 / 0):
            with self.assertRaises(ZeroDivisionError):
                cliente().post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertEqual(audio._em_fila, 0)


class TravaDoWhisper(unittest.TestCase):
    def test_uma_transcricao_por_vez_e_espera_com_prazo(self):
        simultaneas, maximo = [0], [0]

        def rodar(comando, prazo):
            simultaneas[0] += 1
            maximo[0] = max(maximo[0], simultaneas[0])
            time.sleep(0.05)
            simultaneas[0] -= 1
            return mock.Mock(returncode=0, stdout=b'{"texto": "oi"}')

        with mock.patch.object(ferramentas, "_rodar", rodar):
            fios = [threading.Thread(target=ferramentas.transcrever, args=("x", 5)) for _ in range(4)]
            [f.start() for f in fios]
            [f.join() for f in fios]
        self.assertEqual(maximo[0], 1)

        with ferramentas._TRAVA_WHISPER:
            with self.assertRaises(TempoEsgotado):
                ferramentas.transcrever("x", 0.05)


if __name__ == "__main__":
    unittest.main()
