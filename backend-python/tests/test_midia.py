import json
import os
import shutil
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

from midia import ferramentas as reais
from midia.ferramentas import ErroMidia, TempoEsgotado
from midia.processar import caminho_do_anexo, processar, retomar_segundo_plano
from midia.worker import STREAM, tratar, varrer


class Conexao:
    """Banco falso: guarda as linhas e devolve a do anexo."""

    def __init__(self, banco):
        self.banco = banco

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, consulta, params=()):
        self.banco["chamadas"].append((consulta, params))
        if consulta.lstrip().startswith("SELECT"):
            return SimpleNamespace(fetchone=lambda: self.banco["linha"])
        return SimpleNamespace(fetchone=lambda: None)


class MidiaTeste(unittest.TestCase):
    def setUp(self):
        self.pasta = tempfile.TemporaryDirectory()
        self.anterior = os.environ.get("ANEXOS_DIR")
        os.environ["ANEXOS_DIR"] = self.pasta.name
        self.arquivo = Path(self.pasta.name) / "a.png"
        self.arquivo.write_bytes(b"x")
        self.banco = {"linha": ("IMAGEM", "a.png", "RECEBIDO", None), "chamadas": []}

    def tearDown(self):
        if self.anterior is None:
            os.environ.pop("ANEXOS_DIR", None)
        else:
            os.environ["ANEXOS_DIR"] = self.anterior
        self.pasta.cleanup()

    def rodar(self, **ferramentas):
        ferramentas.setdefault("duracao", lambda c, p, exigir_audio=True: 10.0)
        return processar(
            "id-1", abrir=lambda: Conexao(self.banco), ferramentas=SimpleNamespace(**ferramentas)
        )

    def resultado(self):
        return self.banco["chamadas"][-1][1]

    def test_imagem_com_texto_fica_processada(self):
        self.assertEqual(self.rodar(ocr=lambda c, p: "Encaminhamento ortopedia"), "PROCESSADO")
        self.assertEqual(self.resultado()[:2], ("PROCESSADO", "Encaminhamento ortopedia"))

    def test_imagem_sem_texto_nao_inventa_texto(self):
        self.assertEqual(self.rodar(ocr=lambda c, p: ""), "SEM_TEXTO")
        self.assertEqual(self.resultado()[:2], ("SEM_TEXTO", None))

    def test_falha_so_do_anexo_guarda_um_codigo_curto(self):
        def quebrar(c, p):
            raise ErroMidia("ARQUIVO_INVALIDO")

        self.assertEqual(self.rodar(ocr=quebrar), "FALHOU")
        self.assertEqual(self.resultado()[:3], ("FALHOU", None, "ARQUIVO_INVALIDO"))

    def test_erro_inesperado_nao_derruba_nem_vaza_mensagem(self):
        def quebrar(c, p):
            raise RuntimeError("conteúdo secreto")

        self.assertEqual(self.rodar(ocr=quebrar), "FALHOU")
        self.assertNotIn("secreto", str(self.resultado()))

    def test_anexo_pronto_nao_e_refeito_na_reentrega(self):
        self.banco["linha"] = ("IMAGEM", "a.png", "PROCESSADO", None)
        self.assertEqual(self.rodar(ocr=lambda c, p: "novo"), "IGNORADO")
        self.assertEqual(len(self.banco["chamadas"]), 1)

    def test_tempo_esgotado_de_video_vira_evidencia(self):
        self.banco["linha"] = ("VIDEO", "a.png", "RECEBIDO", None)

        def estourar(*args):
            raise TempoEsgotado()

        self.assertEqual(self.rodar(tem_audio=estourar), "EVIDENCIA")
        self.assertEqual(self.resultado()[:3], ("EVIDENCIA", None, "TEMPO_ESGOTADO"))

    def test_tempo_esgotado_de_audio_falha_e_pode_reprocessar(self):
        self.banco["linha"] = ("AUDIO", "a.png", "RECEBIDO", None)

        def estourar(*args):
            raise TempoEsgotado()

        self.assertEqual(self.rodar(transcrever=estourar), "FALHOU")

    def test_midia_com_mais_de_5_minutos_nao_e_lida(self):
        for tipo in ("AUDIO", "VIDEO"):
            self.banco["linha"] = (tipo, "a.png", "RECEBIDO", None)
            lido = lambda *a: self.fail("não deve ler")
            self.assertEqual(
                self.rodar(duracao=lambda c, p, exigir_audio=True: 300.5, transcrever=lido, tem_audio=lido),
                "FALHOU",
            )
            self.assertEqual(self.resultado()[:3], ("FALHOU", None, "MUITO_LONGO"))

    def test_midia_de_exatamente_5_minutos_e_lida(self):
        self.banco["linha"] = ("AUDIO", "a.png", "RECEBIDO", None)
        self.assertEqual(
            self.rodar(duracao=lambda c, p, exigir_audio=True: 300.0, transcrever=lambda c, p: "ok"), "PROCESSADO"
        )

    def test_video_sem_audio_le_so_os_quadros(self):
        self.banco["linha"] = ("VIDEO", "a.png", "RECEBIDO", None)
        quadro = Path(self.pasta.name) / "q.png"
        ferramentas = {
            "tem_audio": lambda c, p: False,
            "extrair_audio": lambda *a: self.fail("sem trilha de áudio"),
            "transcrever": lambda *a: self.fail("sem trilha de áudio"),
            "quadros": lambda c, pasta, p: [quadro],
            "ocr": lambda c, p: "texto na tela",
        }
        self.assertEqual(self.rodar(**ferramentas), "PROCESSADO")
        self.assertEqual(self.resultado()[1], "[Quadro 1] texto na tela")

    def test_video_junta_fala_e_texto_dos_quadros(self):
        self.banco["linha"] = ("VIDEO", "a.png", "RECEBIDO", None)
        quadro = Path(self.pasta.name) / "q.png"
        self.rodar(
            tem_audio=lambda c, p: True,
            extrair_audio=lambda *a: None,
            transcrever=lambda c, p: "preciso de exame",
            quadros=lambda c, pasta, p: [quadro],
            ocr=lambda c, p: "Hospital",
        )
        self.assertEqual(self.resultado()[1], "[Fala] preciso de exame\n[Quadro 1] Hospital")

    def test_caminho_fora_do_volume_e_recusado(self):
        for chave in ("../fora", "/etc/passwd", "nao-existe.png"):
            with self.assertRaises(ErroMidia):
                caminho_do_anexo(chave)

    def test_retoma_video_preso_em_segundo_plano_depois_de_queda(self):
        # M-2: ao iniciar, EM_SEGUNDO_PLANO volta para a fila de segundo plano.
        class ConexaoUpdate(Conexao):
            def execute(self, consulta, params=()):
                self.banco["chamadas"].append((consulta, params))
                return SimpleNamespace(rowcount=1)

        total = retomar_segundo_plano(abrir=lambda: ConexaoUpdate(self.banco))
        consulta = self.banco["chamadas"][-1][0]
        self.assertEqual(total, 1)
        self.assertIn("SET detalhe = 'TEMPO_ESGOTADO'", consulta)
        self.assertIn("detalhe = 'EM_SEGUNDO_PLANO'", consulta)

    def test_prazo_mata_a_ferramenta(self):
        with self.assertRaises(TempoEsgotado):
            reais._rodar(["sleep", "5"], 0.1)

    @unittest.skipUnless(shutil.which("tesseract"), "tesseract ausente")
    def test_ocr_real_le_texto_de_imagem_ficticia(self):
        from PIL import Image, ImageDraw, ImageFont

        imagem = Image.new("RGB", (900, 160), "white")
        ImageDraw.Draw(imagem).text((20, 40), "Encaminhamento ortopedia", fill="black", font=ImageFont.load_default(size=60))
        imagem.save(self.arquivo)
        self.assertIn("ortopedia", reais.ocr(self.arquivo, 60).lower())

    def test_ocr_de_arquivo_corrompido_falha_com_codigo(self):
        self.arquivo.write_bytes(b"isto nao e imagem")
        with self.assertRaises(ErroMidia) as contexto:
            reais.ocr(self.arquivo, 5)
        self.assertEqual(contexto.exception.codigo, "ARQUIVO_INVALIDO")


class RedisFalso:
    def __init__(self):
        self.confirmadas = []

    async def xack(self, stream, grupo, message_id):
        self.confirmadas.append((stream, message_id))


class WorkerTeste(unittest.IsolatedAsyncioTestCase):
    async def test_confirma_depois_de_processar(self):
        redis, vistos = RedisFalso(), []
        await tratar(redis, "1-0", {"dados": json.dumps({"anexoId": "a1"})}, 1, executar=vistos.append)
        self.assertEqual(vistos, ["a1"])
        self.assertEqual(redis.confirmadas, [(STREAM, "1-0")])

    async def test_banco_fora_nao_confirma_para_tentar_de_novo(self):
        redis = RedisFalso()

        def falhar(_):
            raise OSError("banco")

        await tratar(redis, "1-0", {"dados": json.dumps({"anexoId": "a1"})}, 1, executar=falhar)
        self.assertEqual(redis.confirmadas, [])

    async def test_mensagem_invalida_e_descartada(self):
        redis = RedisFalso()
        await tratar(redis, "1-0", {"dados": "nao e json"}, 1, executar=self.fail)
        self.assertEqual(redis.confirmadas, [(STREAM, "1-0")])

    async def test_varredura_processa_primeiro_o_pendente_depois_o_video_atrasado(self):
        feitos = []
        await varrer(executar=lambda i, **k: feitos.append((i, k)), pendente=lambda: "p1", fundo=lambda: "v1")
        await varrer(executar=lambda i, **k: feitos.append((i, k)), pendente=lambda: None, fundo=lambda: "v1")
        self.assertEqual(feitos, [("p1", {}), ("v1", {"segundo_plano": True})])


if __name__ == "__main__":
    unittest.main()
