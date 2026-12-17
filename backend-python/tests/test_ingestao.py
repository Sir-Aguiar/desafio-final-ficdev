import tempfile
import unittest
import uuid
from pathlib import Path

from docx import Document
from openpyxl import Workbook

from ingestao.erros import ErroIngestao
from ingestao.extrair import extrair
from ingestao.fatiar import fatiar
from ingestao.metadados import normalizar
from ingestao.persistir import montar_linhas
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

    def test_rejeita_extensao_desconhecida(self):
        with tempfile.TemporaryDirectory() as pasta:
            arquivo = Path(pasta) / "foto.png"
            arquivo.write_bytes(b"nao")
            with self.assertRaisesRegex(ErroIngestao, "PDF, DOCX"):
                extrair(arquivo)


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
