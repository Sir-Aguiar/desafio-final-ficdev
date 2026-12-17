import tempfile
import unittest
import uuid
from pathlib import Path
from unittest import mock

from docx import Document
from fpdf import FPDF
from openpyxl import Workbook

from ingestao import extrair as modulo_extrair
from ingestao.erros import ErroIngestao
from ingestao.extrair import extrair, extrair_blocos, texto_legivel
from ingestao.job import codigo_de
from ingestao.fatiar import fatiar
from ingestao.metadados import normalizar
from ingestao.persistir import gravar, montar_linhas
from ingestao.servico import ingerir


class FatiarTeste(unittest.TestCase):
    def test_texto_curto_vira_um_trecho(self):
        self.assertEqual(fatiar("  Orientação de medicamento.  "), ["Orientação de medicamento."])

    def test_texto_longo_sobrepoe_o_trecho_anterior(self):
        texto = " ".join(f"palavra{i}" for i in range(600))
        fatias = fatiar(texto)
        self.assertGreater(len(fatias), 1)
        self.assertIn(fatias[0][-30:], fatias[1])


class MetadadosTeste(unittest.TestCase):
    def test_aceita_os_campos_do_formulario(self):
        servico = str(uuid.uuid4())
        dados = normalizar(
            {
                "titulo": " Manual ",
                "tipo": "norma",
                "servico": servico,
                "modelo": "text-embedding-3-large",
                "inicioVigencia": "10/12/2026",
                "fimVigencia": "2026-12-31",
                "tags": " saúde, medicamento ",
                "autor": "",
            }
        )
        self.assertEqual(dados.titulo, "Manual")
        self.assertEqual(dados.servico_id, servico)
        self.assertEqual(dados.modelo_embedding, "text-embedding-3-large")
        self.assertEqual(dados.inicio_vigencia.isoformat(), "2026-12-10")
        self.assertEqual(dados.tags, ["saúde", "medicamento"])
        self.assertIsNone(dados.autor)

    def test_rejeita_fim_de_vigencia_anterior(self):
        with self.assertRaisesRegex(ErroIngestao, "fim de vigência"):
            normalizar(
                {
                    "titulo": "Manual",
                    "tipo": "norma",
                    "inicioVigencia": "2026-12-31",
                    "fimVigencia": "10/12/2026",
                }
            )


class ExtrairTeste(unittest.TestCase):
    def test_le_txt_csv_docx_e_xlsx(self):
        with tempfile.TemporaryDirectory() as pasta:
            base = Path(pasta)
            txt = base / "nota.txt"
            txt.write_text("Texto do acervo\n", encoding="utf-8")
            csv = base / "lista.csv"
            csv.write_text("nome,dose\ndipirona,500 mg\n", encoding="utf-8")
            docx = base / "orientacao.docx"
            documento = Document()
            documento.add_paragraph("Parágrafo do ofício")
            documento.save(docx)
            xlsx = base / "planilha.xlsx"
            livro = Workbook()
            aba = livro.active
            aba.title = "Itens"
            aba.append(["nome", "dose"])
            aba.append(["dipirona", "500 mg"])
            livro.save(xlsx)

            self.assertIn("Texto do acervo", extrair(txt)[0])
            self.assertEqual(extrair(txt)[1], "text/plain")
            self.assertIn("dipirona | 500 mg", extrair(csv)[0])
            self.assertIn("Parágrafo do ofício", extrair(docx)[0])
            self.assertIn("Itens", extrair(xlsx)[0])
            self.assertIn("dipirona | 500 mg", extrair(xlsx)[0])
            self.assertEqual(extrair_blocos(csv)[0][1].origem, {"linha": 2})
            self.assertEqual(extrair_blocos(txt)[0][0].origem, {"linha": 1})
            self.assertEqual(
                extrair_blocos(xlsx)[0][-1].origem, {"aba": "Itens", "linha": 2}
            )

    def test_rejeita_extensao_desconhecida(self):
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = Path(pasta) / "foto.png"
            arquivo.write_bytes(b"nao")
            with self.assertRaisesRegex(ErroIngestao, "PDF, DOCX"):
                extrair(arquivo)


def _pdf_fictício(pasta: str) -> Path:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=12)
    pdf.cell(text="Orientação terapêutica fictícia")
    caminho = Path(pasta) / "navegador.pdf"
    pdf.output(str(caminho))
    return caminho


class PdfTeste(unittest.TestCase):
    def test_valida_acentos_quebrados(self):
        self.assertTrue(texto_legivel("Orientação terapêutica, ação e saúde."))
        self.assertFalse(texto_legivel("terap锚utica"))
        self.assertFalse(texto_legivel("orienta\u00c3\u00a7\u00c3\u00a3o"))
        self.assertFalse(texto_legivel("   "))
        # Letras trocadas, sem caractere de controle.
        self.assertFalse(texto_legivel("7HUDSXWLFD PHGLFDPHQWRV SDUD R WUDWDPHQWR GD GRHQFD"))
        # PDF curto e válido não é reprovado; quebra de página não conta como estranha.
        self.assertTrue(texto_legivel("Ata nº 3"))
        self.assertTrue(texto_legivel("Orientação sobre medicamentos para o tratamento da doença.\f"))

    def test_pdf_bom_nao_chama_alternativos(self):
        with tempfile.TemporaryDirectory() as pasta:
            with mock.patch.object(modulo_extrair, "_pdftotext_paginas") as poppler, mock.patch.object(
                modulo_extrair, "_ocr_paginas"
            ) as ocr:
                texto, mime = extrair(_pdf_fictício(pasta))
        self.assertIn("terapêutica", texto)
        self.assertEqual(mime, "application/pdf")
        poppler.assert_not_called()
        ocr.assert_not_called()

    def test_texto_quebrado_cai_no_extrator_alternativo(self):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = _pdf_fictício(pasta)
            with mock.patch("pypdf.PageObject.extract_text", return_value="terap锚utica"), mock.patch.object(
                modulo_extrair, "_pdftotext_paginas", return_value=["terapêutica"]
            ), mock.patch.object(modulo_extrair, "_ocr_paginas") as ocr:
                texto, _ = extrair(caminho)
        self.assertEqual(texto, "terapêutica")
        ocr.assert_not_called()

    def test_ocr_e_o_ultimo_recurso(self):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = _pdf_fictício(pasta)
            with mock.patch("pypdf.PageObject.extract_text", return_value=""), mock.patch.object(
                modulo_extrair, "_pdftotext_paginas", return_value=["terap锚utica"]
            ), mock.patch.object(modulo_extrair, "_ocr_paginas", return_value=["terapêutica"]):
                texto, _ = extrair(caminho)
        self.assertEqual(texto, "terapêutica")

    def test_nenhum_metodo_legivel_falha_com_motivo(self):
        with tempfile.TemporaryDirectory() as pasta:
            caminho = _pdf_fictício(pasta)
            with mock.patch("pypdf.PageObject.extract_text", return_value="terap锚utica"), mock.patch.object(
                modulo_extrair, "_pdftotext_paginas", return_value=["terap锚utica"]
            ), mock.patch.object(modulo_extrair, "_ocr_paginas", return_value=[""]):
                with self.assertRaisesRegex(ErroIngestao, "com qualidade"):
                    extrair(caminho)

    def test_poppler_real_le_utf8(self):
        with tempfile.TemporaryDirectory() as pasta:
            texto = modulo_extrair._pdftotext(_pdf_fictício(pasta))
        if not texto:
            self.skipTest("pdftotext indisponível")
        self.assertIn("terapêutica", texto)


class PersistirTeste(unittest.TestCase):
    def test_modelo_grande_vai_para_halfvec(self):
        dados = normalizar(
            {
                "titulo": "Manual",
                "tipo": "norma",
                "modeloEmbedding": "text-embedding-3-large",
                "tags": ['aspas "internas"'],
            }
        )
        linhas = montar_linhas(dados, "manual.pdf", "application/pdf", ["trecho"], [[0.5] * 3072])
        self.assertIsNone(linhas[0][5])
        self.assertTrue(linhas[0][6].startswith("[0.50000000,"))
        self.assertEqual(linhas[0][14], '{"aspas \\"internas\\""}')
        linhas_com_origem = montar_linhas(
            dados, "manual.pdf", "application/pdf", ["trecho"], [[0.5] * 3072], [{"pagina": 2}], "job-1", 3
        )
        self.assertEqual(linhas_com_origem[0][17].obj["origem"], {"pagina": 2})
        self.assertEqual(linhas_com_origem[0][17].obj["versao"], 3)
        self.assertEqual(linhas_com_origem[0][17].obj["jobId"], "job-1")

    def test_substitui_os_trechos_quando_ha_documento(self):
        documento = str(uuid.uuid4())
        bruto = {"titulo": "Manual", "tipo": "norma", "documentoId": documento}
        caminho = None
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / "manual.txt"
            caminho.write_text("Conteúdo indexável do manual.", encoding="utf-8")
            conexao = ConexaoFalsa()

            def embed(textos, modelo):
                self.assertEqual(modelo, "text-embedding-3-small")
                return [[0.25] * 1536 for _ in textos]

            resultado = ingerir(caminho, bruto, embed=embed, abrir=lambda: conexao)

        self.assertEqual(resultado["trechos"], 1)
        self.assertEqual(resultado["documentoId"], documento)
        self.assertIn('pg_advisory_xact_lock', conexao.comandos[0][1])
        self.assertEqual(conexao.comandos[0][2], (documento,))
        self.assertIn('DELETE FROM operacao."TrechoDocumento"', conexao.comandos[1][1])
        self.assertIn("embeddingPequeno", conexao.comandos[2][1])
        self.assertEqual(len(conexao.comandos[2][2]), 1)


class JobTeste(unittest.TestCase):
    def test_codigo_curto_nao_repete_o_motivo(self):
        self.assertEqual(codigo_de("O PDF está protegido por senha."), "PDF_PROTEGIDO")
        self.assertEqual(codigo_de("A indexação excedeu as tentativas."), "LIMITE_TENTATIVAS")
        self.assertEqual(codigo_de("algo inesperado"), "FALHA_INDEXACAO")

    def test_nao_reindexa_job_que_ja_terminou(self):
        documento = str(uuid.uuid4())
        with tempfile.TemporaryDirectory() as pasta:
            caminho = Path(pasta) / "manual.txt"
            caminho.write_text("Conteúdo indexável do manual.", encoding="utf-8")
            conexao = ConexaoSituacao("INDEXADO")

            def embed(_textos, _modelo):
                raise AssertionError("não deveria gerar embedding de novo")

            resultado = ingerir(
                caminho,
                {
                    "titulo": "Manual",
                    "tipo": "norma",
                    "documentoId": documento,
                    "jobId": str(uuid.uuid4()),
                },
                embed=embed,
                abrir=lambda: conexao,
            )

        self.assertTrue(resultado["ignorado"])
        self.assertEqual(resultado["trechos"], 0)
        self.assertTrue(conexao.confirmou)

    def test_job_encerrado_nao_apaga_o_indice(self):
        documento = str(uuid.uuid4())
        conexao = ConexaoJob("FALHOU")
        total = gravar(
            conexao,
            normalizar({"titulo": "Manual", "tipo": "norma", "documentoId": documento}),
            "manual.txt",
            "text/plain",
            ["trecho"],
            [[0.25] * 1536],
            [{"linha": 1}],
            str(uuid.uuid4()),
            2,
        )
        self.assertEqual(total, 0)
        self.assertFalse(any("DELETE" in comando for comando in conexao.comandos))


class ConexaoSituacao:
    def __init__(self, situacao):
        self.situacao = situacao
        self.confirmou = False

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, _consulta, _params=None):
        return Resultado((self.situacao,))

    def commit(self):
        self.confirmou = True


class Resultado:
    def __init__(self, linha):
        self.linha = linha

    def fetchone(self):
        return self.linha


class ConexaoJob:
    def __init__(self, situacao):
        self.situacao = situacao
        self.comandos = []

    def transaction(self):
        return self

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, consulta, params=None):
        self.comandos.append(consulta)
        return Resultado((self.situacao,))

    def cursor(self):
        return CursorFalso(self)


class ConexaoFalsa:
    def __init__(self):
        self.comandos = []

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def transaction(self):
        return self

    def execute(self, consulta, params=None):
        self.comandos.append(("um", consulta, params))

    def cursor(self):
        return CursorFalso(self)


class CursorFalso:
    def __init__(self, dono):
        self.dono = dono

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def executemany(self, consulta, linhas):
        self.dono.comandos.append(("muitos", consulta, linhas))


if __name__ == "__main__":
    unittest.main()
