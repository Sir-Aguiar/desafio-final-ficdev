import os
import unittest
from unittest import mock

import requests

import cliente

SESSAO = "3f2c8e0a-9b1d-4c6e-8a7f-1d2e3f4a5b6c"


def resposta(status=200, corpo=None, conteudo=b""):
    r = mock.Mock(status_code=status, ok=status < 400, content=conteudo)
    r.json.return_value = corpo if corpo is not None else {}
    return r


@mock.patch.dict(os.environ, {"CHATBOT_API_TOKEN": "token-ficticio", "BACKEND_URL": "http://backend:3000"})
class Cliente(unittest.TestCase):
    def test_envia_token_e_ip_so_no_servidor(self):
        with mock.patch("requests.request", return_value=resposta(corpo={"resposta": "oi", "minuta": True})) as r:
            saida = cliente.enviar(SESSAO, SESSAO, "oi", "203.0.113.7")
        self.assertEqual(saida, cliente.Resposta("oi", True))
        args, opcoes = r.call_args
        self.assertEqual(args[1], "http://backend:3000/chatbot/web/mensagem")
        self.assertEqual(opcoes["headers"]["Authorization"], "Bearer token-ficticio")
        self.assertEqual(opcoes["headers"]["X-Cidadao-IP"], "203.0.113.7")
        self.assertEqual(opcoes["json"], {"sessao": SESSAO, "mensagem": SESSAO, "texto": "oi"})

    def test_falha_de_rede_vira_mensagem_para_o_cidadao(self):
        with mock.patch("requests.request", side_effect=requests.ConnectionError("host interno")):
            with self.assertRaises(cliente.Falha) as erro:
                cliente.enviar(SESSAO, SESSAO, "oi")
        self.assertEqual(erro.exception.mensagem, cliente.FALHA_PADRAO)
        self.assertNotIn("interno", erro.exception.mensagem)

    def test_limite_e_entrada_recusada(self):
        with mock.patch("requests.request", return_value=resposta(429)):
            with self.assertRaises(cliente.Falha) as erro:
                cliente.enviar(SESSAO, SESSAO, "oi")
        self.assertEqual(erro.exception.mensagem, cliente.FALHA_LIMITE)
        with mock.patch("requests.request", return_value=resposta(400)):
            with self.assertRaises(cliente.Falha) as erro:
                cliente.enviar(SESSAO, SESSAO, "oi")
        self.assertFalse(erro.exception.reenviar)

    def test_backend_fora_do_ar(self):
        with mock.patch("requests.request", return_value=resposta(502, {"message": "x"})):
            with self.assertRaises(cliente.Falha):
                cliente.enviar(SESSAO, SESSAO, "oi")

    def test_anexo_repassa_bytes_sem_interpretar(self):
        with mock.patch("requests.request", return_value=resposta(corpo={"resposta": "Recebi", "aceito": True})) as r:
            saida = cliente.enviar_anexo(SESSAO, SESSAO, "IMAGEM", b"\xff\xd8\xff", "203.0.113.7")
        self.assertEqual(saida, ("Recebi", True))
        opcoes = r.call_args.kwargs
        self.assertEqual(opcoes["data"], b"\xff\xd8\xff")
        self.assertEqual(opcoes["params"], {"sessao": SESSAO, "mensagem": SESSAO, "tipo": "IMAGEM"})
        self.assertEqual(opcoes["headers"]["Content-Type"], "application/octet-stream")

    def test_audio_devolve_texto_entendido_so_se_aceito(self):
        corpo = {"resposta": "ok", "transcricao": "quero consulta", "aceito": True, "minuta": False}
        with mock.patch("requests.request", return_value=resposta(corpo=corpo)) as r:
            self.assertEqual(cliente.enviar_audio(SESSAO, SESSAO, b"RIFF"), ("ok", "quero consulta", False))
        self.assertEqual(r.call_args.kwargs["params"], {"sessao": SESSAO, "mensagem": SESSAO})
        self.assertTrue(r.call_args.args[1].endswith("/audio"))
        corpo = {"resposta": "ok", "transcricao": None, "aceito": False, "minuta": False}
        with mock.patch("requests.request", return_value=resposta(corpo=corpo)):
            self.assertEqual(cliente.enviar_audio(SESSAO, SESSAO, b"RIFF"), ("ok", None, False))

    def test_audio_com_resposta_invalida_falha(self):
        with mock.patch("requests.request", return_value=resposta(corpo={})):
            with self.assertRaises(cliente.Falha):
                cliente.enviar_audio(SESSAO, SESSAO, b"RIFF")

    def test_minuta_indisponivel(self):
        with mock.patch("requests.request", return_value=resposta(404)):
            self.assertIsNone(cliente.minuta(SESSAO))
        with mock.patch("requests.request", return_value=resposta(200, conteudo=b"%PDF")):
            self.assertEqual(cliente.minuta(SESSAO), b"%PDF")


if __name__ == "__main__":
    unittest.main()
