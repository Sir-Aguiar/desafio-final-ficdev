"""QA Parte 8: lacunas encontradas. Duração desconhecida deve ser recusada (QA-P8-02)."""

import os
import unittest
from unittest import mock

from fastapi import FastAPI
from fastapi.testclient import TestClient

import audio
from midia import ferramentas

AUTORIZACAO = {"Authorization": "Bearer token-ficticio"}
CORPO = b"OggS" + b"\0" * 64


@mock.patch.dict(os.environ, {"CHATBOT_API_TOKEN": "token-ficticio"})
class DuracaoDesconhecida(unittest.TestCase):
    def test_audio_sem_duracao_conhecida_nao_passa_pelo_limite_de_5_min(self):
        """ffprobe devolve N/A (webm gravado no navegador): `duracao` vira None e o limite não vale."""
        app = FastAPI()
        app.include_router(audio.router)
        with mock.patch.object(ferramentas, "duracao", lambda c, p, e=True: None), mock.patch.object(
            ferramentas, "transcrever", lambda c, p: "texto"
        ):
            r = TestClient(app).post("/audio/transcrever", content=CORPO, headers=AUTORIZACAO)
        self.assertNotEqual(r.status_code, 200)
