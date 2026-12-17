import io
import unittest
from pypdf import PdfReader
from gerencial import Relatorio, gerar_pdf


class GerencialTest(unittest.TestCase):
    def test_snapshot_com_paginacao_e_sem_processos(self):
        pacote = {
            "periodo": {"inicio": "2026-10-19", "fim": "2026-12-13"},
            "filtros": {"categorias": ["ORIENTACOES"]},
            "versaoDados": {"extraidoEm": "2026-12-14T03:00:00Z", "ultimoEventoEm": None},
            "indicadores": [{"nome": "Taxa", "valor": None, "n": 0, "unidade": "%"}],
            "linhas": [{"grupo": "atendimento", "eixo": "SES01", "serie": "ORIENTADO",
                        "valor": 8, "categoria": "ORIENTACOES"}],
        }
        dados = Relatorio(pacote=pacote, versao=2, previa=True, texto="Resumo revisado")
        paginas = PdfReader(io.BytesIO(gerar_pdf(dados))).pages
        self.assertGreater(len(paginas), 1)
        for pagina in paginas:
            self.assertIn("Secretaria de Estado de Saúde", pagina.extract_text())
        texto = paginas[0].extract_text()
        self.assertIn("PRÉVIA", texto)
        self.assertIn("Resumo revisado", texto)
        self.assertIn("13/12/2026 23:00", texto)
        dados.previa = False
        dados.pacote["linhas"] = []
        texto = PdfReader(io.BytesIO(gerar_pdf(dados))).pages[0].extract_text()
        self.assertIn("APROVADA", texto)
        self.assertNotIn("PRÉVIA", texto)
