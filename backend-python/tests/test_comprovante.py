import io
import os
import unittest
from datetime import date, datetime, timezone
from unittest import mock

from pypdf import PdfReader

from comprovante import Solicitacao, comprovante, gerar_pdf, somar_dias_uteis

DADOS = {
    "protocolo": "MT-2026-000001",
    "cenario": "Exame",
    "rotulo_indicacao": "Tem pedido médico",
    "indicacao": "Sim",
    "municipio": "Sinop",
    "rotulo_detalhe": "Exame",
    "detalhe": "Ressonância",
    "motivo": "Dor no joelho 😀 " * 40,
    "nome": "Pessoa Fictícia",
    "telefone": "65999990000",
}


class Pedido:
    def __init__(self, autorizacao):
        self.headers = {"authorization": autorizacao}


def texto_do_pdf(pdf):
    paginas = PdfReader(io.BytesIO(pdf)).pages
    return " ".join(" ".join(p.extract_text() for p in paginas).split())


class ComprovanteTest(unittest.TestCase):
    def test_conteudo(self):
        texto = texto_do_pdf(
            gerar_pdf(Solicitacao(**DADOS), datetime(2026, 12, 17, 1, tzinfo=timezone.utc))
        )
        for trecho in (
            "Secretaria de Estado de Saúde de Mato Grosso",
            "MT-2026-000001",
            "16/12/2026 21:00",
            "em análise",
            "15 dias úteis, até 06/01/2027",
            "Ressonância",
            "Pessoa Fictícia",
            "65999990000",
            "não é o pedido formal e não garante atendimento",
        ):
            self.assertIn(trecho, texto)
        self.assertNotIn("Viável", texto)

    def test_prazo_configuravel(self):
        with mock.patch.dict(os.environ, {"PRAZO_ANALISE_DIAS_UTEIS": "2"}):
            texto = texto_do_pdf(gerar_pdf(Solicitacao(**DADOS), datetime.now(timezone.utc)))
        self.assertIn("2 dias úteis", texto)

    def test_fim_de_semana_nao_conta(self):
        self.assertEqual(somar_dias_uteis(date(2026, 12, 18), 1), date(2026, 12, 21))

    def test_exige_o_token(self):
        for token, autorizacao in (("", "Bearer "), ("segredo", "Bearer outro")):
            with mock.patch.dict(os.environ, {"CHATBOT_API_TOKEN": token}):
                with self.assertRaises(Exception) as erro:
                    comprovante(Solicitacao(**DADOS), Pedido(autorizacao))
                self.assertEqual(erro.exception.status_code, 401)
        with mock.patch.dict(os.environ, {"CHATBOT_API_TOKEN": "segredo"}):
            resposta = comprovante(Solicitacao(**DADOS), Pedido("Bearer segredo"))
        self.assertTrue(resposta.body.startswith(b"%PDF"))


if __name__ == "__main__":
    unittest.main()
