import contextlib
import unittest
from unittest import mock

from streamlit.testing.v1 import AppTest

import cliente

SID = "3f2c8e0a-9b1d-4c6e-8a7f-1d2e3f4a5b6c"
VAZIO = {"bloqueado": False, "dado": None}


@contextlib.contextmanager
def tela(lido=VAZIO):
    gravar = mock.Mock()
    with mock.patch("armazenamento.ler", return_value=lido), mock.patch("armazenamento.gravar", gravar):
        yield gravar


class Entrada:
    """O AppTest ainda não simula `st.chat_input(accept_file=True)`: a entrada vem desta fila."""

    def __init__(self, text="", files=()):
        self.text = text
        self.files = list(files)


class Arquivo:
    def __init__(self, tipo="image/png", conteudo=b"\x89PNG", tamanho=None):
        self.type = tipo
        self.file_id = "arquivo-1"
        self._conteudo = conteudo
        self.size = tamanho if tamanho is not None else len(conteudo)

    def getvalue(self):
        return self._conteudo


def digitar(*entradas):
    fila = list(entradas)
    return mock.patch("streamlit.chat_input", side_effect=lambda *a, **k: fila.pop(0) if fila else None)


def gravar(*gravacoes):
    fila = list(gravacoes)
    return mock.patch("streamlit.audio_input", side_effect=lambda *a, **k: fila.pop(0) if fila else None)


def abrir():
    return AppTest.from_file("app.py", default_timeout=10).run()


def textos(at):
    return [m.value for m in at.markdown]


class App(unittest.TestCase):
    def test_avisos_tratam_o_chat_como_producao_e_mantem_a_transparencia(self):
        with tela(), digitar(None), gravar(None):
            at = abrir()
        legendas = " ".join(c.value for c in at.caption)
        for proibido in ("protótipo", "prototipo", "fictício", "ficticio", "homologação"):
            self.assertNotIn(proibido, legendas.lower())
        for mantido in ("assistente virtual", "OpenAI", "192", "190", "denúncia", "15 minutos"):
            self.assertIn(mantido, legendas)

    def test_anexo_fica_habilitado_em_qualquer_etapa_para_o_documento_de_apoio(self):
        with tela(), gravar(None), mock.patch("streamlit.chat_input", return_value=None) as entrada:
            abrir()
        self.assertTrue(entrada.call_args.kwargs.get("accept_file"))
        self.assertIn("png", [e.lower().lstrip(".") for e in entrada.call_args.kwargs.get("file_type", [])])

    def test_gravacao_vira_mensagem_com_o_texto_entendido(self):
        with tela() as gravar_historico, digitar(None), gravar(None, Arquivo("audio/wav", b"RIFF")), mock.patch(
            "cliente.enviar_audio", return_value=("Resposta", "quero consulta", False)
        ) as enviar:
            at = abrir()
            at.run()
        enviar.assert_called_once()
        self.assertEqual(enviar.call_args.args[2], b"RIFF")
        self.assertEqual([m["t"] for m in at.session_state.mensagens], ["Áudio: “quero consulta”", "Resposta"])
        self.assertEqual(at.session_state.gravacoes, 1)
        self.assertEqual(len(at.exception), 0)

    def test_audio_anexado_vai_ao_endpoint_de_audio(self):
        with tela(), digitar(None, Entrada("", [Arquivo("audio/ogg", b"OggS")])), gravar(), mock.patch(
            "cliente.enviar_audio", return_value=("Resposta", "oi", False)
        ) as audio, mock.patch("cliente.enviar_anexo") as anexo:
            at = abrir()
            at.run()
        audio.assert_called_once()
        anexo.assert_not_called()

    def test_gravacao_que_falhou_nao_e_reenviada_a_cada_interacao(self):
        gravacao = Arquivo("audio/wav", b"RIFF")
        falha = cliente.Falha(cliente.FALHA_AUDIO)
        with tela(), digitar(None, None), gravar(gravacao, gravacao), mock.patch(
            "cliente.enviar_audio", side_effect=falha
        ) as enviar:
            at = abrir()
            at.run()
        self.assertEqual(enviar.call_count, 1)

    def test_audio_nao_entendido_nao_vira_mensagem_do_cidadao(self):
        with tela(), digitar(None), gravar(None, Arquivo("audio/wav", b"RIFF")), mock.patch(
            "cliente.enviar_audio", return_value=("Não consegui entender o áudio.", None, False)
        ):
            at = abrir()
            at.run()
        self.assertEqual([m["t"] for m in at.session_state.mensagens], ["Não consegui entender o áudio."])

    def test_espera_o_navegador_responder(self):
        with tela(None):
            at = abrir()
        self.assertEqual([c.value for c in at.caption], ["Carregando a conversa..."])

    def test_envia_e_mostra_resposta_como_texto(self):
        with tela(), digitar(None, Entrada("<script>alert(1)</script>")), mock.patch(
            "cliente.enviar", return_value=cliente.Resposta("Olá <b>x</b>")
        ) as enviar:
            at = abrir()
            at.run()
        enviar.assert_called_once()
        sessao, mensagem, texto, _ip = enviar.call_args.args
        self.assertEqual(texto, "<script>alert(1)</script>")
        self.assertNotEqual(sessao, mensagem)
        self.assertIn("<script>alert(1)</script>", textos(at))
        self.assertEqual(len(at.exception), 0)

    def test_reenvio_usa_o_mesmo_id_e_nao_duplica_a_mensagem(self):
        falha = cliente.Falha(cliente.FALHA_PADRAO)
        with tela(), digitar(None, Entrada("oi"), Entrada("oi")), mock.patch(
            "cliente.enviar", side_effect=[falha, cliente.Resposta("ok")]
        ) as enviar:
            at = abrir()
            at.run()
            self.assertEqual(at.error[0].value, cliente.FALHA_PADRAO)
            at.run()
        ids = [c.args[1] for c in enviar.call_args_list]
        self.assertEqual(ids[0], ids[1])
        self.assertEqual([m["t"] for m in at.session_state.mensagens], ["oi", "ok"])

    def test_texto_acima_de_4000_avisa_e_nao_envia(self):
        with tela(), digitar(None, Entrada("a" * 4001)), mock.patch("cliente.enviar") as enviar:
            at = abrir()
            at.run()
        enviar.assert_not_called()
        self.assertIn("4000", at.warning[0].value)

    def test_retoma_historico_guardado(self):
        lido = {"bloqueado": False, "dado": {"sid": SID, "ocioso_ms": 1000, "mensagens": [{"a": "c", "t": "oi", "m": False}]}}
        with tela(lido):
            at = abrir()
        self.assertEqual(at.session_state.sid, SID)
        self.assertIn("oi", textos(at))

    def test_historico_apos_10_min_mostra_encerramento_e_nova_sessao(self):
        lido = {
            "bloqueado": False,
            "dado": {"sid": SID, "ocioso_ms": 11 * 60 * 1000, "mensagens": [{"a": "c", "t": "oi", "m": False}]},
        }
        with tela(lido):
            at = abrir()
        self.assertNotEqual(at.session_state.sid, SID)
        self.assertIn("Encerrei o atendimento", at.session_state.mensagens[-1]["t"])

    def test_apagar_zera_a_sessao_e_o_historico(self):
        lido = {"bloqueado": False, "dado": {"sid": SID, "ocioso_ms": 0, "mensagens": [{"a": "c", "t": "oi", "m": False}]}}
        with tela(lido) as armazem, mock.patch("cliente.apagar") as apagar:
            at = abrir()
            at.button[0].click().run()
        apagar.assert_called_once_with(SID)
        self.assertEqual(at.session_state.mensagens, [])
        self.assertNotEqual(at.session_state.sid, SID)
        self.assertEqual(armazem.call_args.args[0]["mensagens"], [])

    def test_armazenamento_bloqueado_avisa_e_nao_grava(self):
        with tela({"bloqueado": True, "dado": None}) as armazem:
            at = abrir()
        armazem.assert_not_called()
        self.assertIn("não volta se você recarregar", " ".join(c.value for c in at.caption))

    def test_minuta_so_com_protocolo(self):
        resposta = cliente.Resposta("Registrado. Protocolo: MT-AB12", True)
        with tela(), digitar(None, Entrada("confirmo")), mock.patch("cliente.enviar", return_value=resposta), mock.patch(
            "cliente.minuta", return_value=b"%PDF"
        ):
            at = abrir()
            at.run()
        self.assertTrue(at.session_state.mensagens[-1]["m"])

    def test_anexo_aceito_repassa_so_os_bytes_e_guarda_apenas_a_frase(self):
        with tela() as armazem, digitar(None, Entrada("", [Arquivo()])), mock.patch(
            "cliente.enviar_anexo", return_value=("Recebi seu arquivo", True)
        ) as anexo:
            at = abrir()
            at.run()
        sessao, _mensagem, categoria, conteudo, _ip = anexo.call_args.args
        self.assertEqual((categoria, conteudo), ("IMAGEM", b"\x89PNG"))
        self.assertEqual(sessao, at.session_state.sid)
        guardado = armazem.call_args.args[0]["mensagens"]
        self.assertEqual([m["t"] for m in guardado], ["Anexo enviado", "Recebi seu arquivo"])

    def test_anexo_recusado_pelo_backend_nao_vira_mensagem_do_cidadao(self):
        recusa = "Arquivos não são aceitos em denúncia por enquanto. Descreva em texto."
        with tela(), digitar(None, Entrada("", [Arquivo()])), mock.patch("cliente.enviar_anexo", return_value=(recusa, False)):
            at = abrir()
            at.run()
        self.assertEqual([m["t"] for m in at.session_state.mensagens], [recusa])

    def test_anexo_acima_de_50_mb_ou_tipo_invalido_nem_sai_do_streamlit(self):
        grande = Arquivo(tamanho=50 * 1024 * 1024 + 1)
        pdf = Arquivo("application/pdf")
        with tela(), digitar(None, Entrada("", [grande, pdf])), mock.patch("cliente.enviar_anexo") as anexo:
            at = abrir()
            at.run()
        anexo.assert_not_called()
        self.assertEqual(len(at.warning), 2)

    def test_ip_do_proxy_vai_ao_backend(self):
        with tela(), digitar(None, Entrada("oi")), mock.patch("cliente.enviar", return_value=cliente.Resposta("ok")) as enviar, mock.patch(
            "logica.ip_do_cidadao", return_value="203.0.113.7"
        ):
            at = abrir()
            at.run()
        self.assertEqual(enviar.call_args.args[3], "203.0.113.7")


if __name__ == "__main__":
    unittest.main()
