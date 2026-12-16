import csv
from pathlib import Path

from openpyxl import load_workbook
from pypdf import PdfReader
from pypdf.errors import PdfReadError
from docx import Document
from docx.opc.exceptions import PackageNotFoundError

from ingestao.erros import ErroIngestao
from ingestao.modelos import EXTENSOES, LIMITE_BYTES


def extrair(caminho: Path) -> tuple[str, str]:
    if not caminho.is_file():
        raise ErroIngestao("Escolha um arquivo.")

    extensao = caminho.suffix.lower()
    mime = EXTENSOES.get(extensao)
    if mime is None:
        raise ErroIngestao("Escolha um PDF, DOCX, CSV, XLSX, TXT ou Markdown.")

    tamanho = caminho.stat().st_size
    if tamanho == 0:
        raise ErroIngestao("Escolha um arquivo com conteúdo.")
    if tamanho > LIMITE_BYTES:
        raise ErroIngestao("Escolha um arquivo de até 25 MB.")

    try:
        if extensao == ".pdf":
            texto = _pdf(caminho)
        elif extensao == ".docx":
            texto = _docx(caminho)
        elif extensao == ".xlsx":
            texto = _xlsx(caminho)
        elif extensao == ".csv":
            texto = _csv(caminho)
        else:
            texto = caminho.read_text(encoding="utf-8-sig")
    except ErroIngestao:
        raise
    except (OSError, UnicodeError, PdfReadError, PackageNotFoundError, csv.Error, ValueError) as erro:
        raise ErroIngestao("Não foi possível ler o arquivo.") from erro

    if not texto.strip():
        raise ErroIngestao("O arquivo não tem texto para indexar.")
    return texto, mime


def _pdf(caminho: Path) -> str:
    leitor = PdfReader(caminho)
    if leitor.is_encrypted:
        raise ErroIngestao("O PDF está protegido por senha.")
    return "\n\n".join((pagina.extract_text() or "") for pagina in leitor.pages)


def _docx(caminho: Path) -> str:
    documento = Document(caminho)
    partes = [paragrafo.text.strip() for paragrafo in documento.paragraphs]
    for tabela in documento.tables:
        for linha in tabela.rows:
            celulas = [celula.text.strip() for celula in linha.cells]
            if any(celulas):
                partes.append(" | ".join(celula for celula in celulas if celula))
    return "\n".join(parte for parte in partes if parte)


def _xlsx(caminho: Path) -> str:
    planilha = load_workbook(caminho, read_only=True, data_only=True)
    try:
        partes: list[str] = []
        for aba in planilha.worksheets:
            linhas: list[str] = []
            for linha in aba.iter_rows(values_only=True):
                celulas = ["" if valor is None else str(valor).strip() for valor in linha]
                if any(celulas):
                    linhas.append(" | ".join(celula for celula in celulas if celula))
            if linhas:
                partes.append(aba.title + "\n" + "\n".join(linhas))
        return "\n\n".join(partes)
    finally:
        planilha.close()


def _csv(caminho: Path) -> str:
    with caminho.open(newline="", encoding="utf-8-sig") as arquivo:
        linhas = []
        for linha in csv.reader(arquivo):
            celulas = [celula.strip() for celula in linha]
            if any(celulas):
                linhas.append(" | ".join(celula for celula in celulas if celula))
    return "\n".join(linhas)
