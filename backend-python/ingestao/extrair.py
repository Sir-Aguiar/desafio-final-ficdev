import csv
import re
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path

from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from openpyxl import load_workbook
from pypdf import PdfReader
from pypdf.errors import PdfReadError

from ingestao.erros import ErroIngestao
from ingestao.modelos import EXTENSOES, LIMITE_BYTES


@dataclass(frozen=True)
class Bloco:
    texto: str
    origem: dict


def extrair(caminho: Path) -> tuple[str, str]:
    blocos, mime = extrair_blocos(caminho)
    return _juntar(blocos), mime


def extrair_blocos(caminho: Path) -> tuple[list[Bloco], str]:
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
            blocos = _pdf_blocos(caminho)
        elif extensao == ".docx":
            blocos = _docx_blocos(caminho)
        elif extensao == ".xlsx":
            blocos = _xlsx_blocos(caminho)
        elif extensao == ".csv":
            blocos = _csv_blocos(caminho)
        else:
            blocos = _texto_blocos(caminho.read_text(encoding="utf-8-sig"))
    except ErroIngestao:
        raise
    except (OSError, UnicodeError, PdfReadError, PackageNotFoundError, csv.Error, ValueError) as erro:
        raise ErroIngestao("Não foi possível ler o arquivo.") from erro

    if not _juntar(blocos).strip():
        raise ErroIngestao("O arquivo não tem texto para indexar.")
    return blocos, mime


def _juntar(blocos: list[Bloco]) -> str:
    return "\n\n".join(bloco.texto for bloco in blocos if bloco.texto.strip())


# Acima disso, o texto do PDF é tratado como quebrado (ex.: "terap锚utica").
LIMITE_SUSPEITOS = 0.01
PAGINAS_OCR = 40
PRAZO_FERRAMENTA_S = 120
_SUSPEITO = re.compile(
    "[\u2e80-\u9fff\ufffd\ue000-\uf8ff\x00-\x08\x0b\x0e-\x1f]"  # CJK, substituição, uso privado, controle
    "|[ÃÂ][\u0080-\u00bf]"  # UTF-8 lido como Latin-1 ("Ã§")
)


# Português tem cerca de 45% de vogais entre as letras; letras trocadas ("7HUDSXWLFD") fogem muito disso.
MIN_LETRAS_VOGAIS = 20
FAIXA_VOGAIS = (0.30, 0.65)
_VOGAIS = set("aeiouáéíóúâêôãõàü")


def texto_legivel(texto: str) -> bool:
    """Com texto, poucos caracteres estranhos e proporção de vogais de português."""
    util = sum(1 for c in texto if not c.isspace())
    if util == 0:
        return False
    if len(_SUSPEITO.findall(texto)) / util > LIMITE_SUSPEITOS:
        return False
    letras = [c.lower() for c in texto if c.isalpha()]
    if len(letras) < MIN_LETRAS_VOGAIS:
        return True
    proporcao = sum(1 for c in letras if c in _VOGAIS) / len(letras)
    return FAIXA_VOGAIS[0] <= proporcao <= FAIXA_VOGAIS[1]


def _pdf_blocos(caminho: Path) -> list[Bloco]:
    leitor = PdfReader(caminho)
    if leitor.is_encrypted:
        raise ErroIngestao("O PDF está protegido por senha.")
    # 1) pypdf; 2) poppler (pdftotext, UTF-8); 3) OCR. Só texto que passa na validação segue.
    for metodo in (
        lambda: [pagina.extract_text() or "" for pagina in leitor.pages],
        lambda: _pdftotext_paginas(caminho),
        lambda: _ocr_paginas(caminho),
    ):
        blocos = _paginas(metodo())
        if texto_legivel(_juntar(blocos)):
            return blocos
    raise ErroIngestao("Não foi possível ler o texto do PDF com qualidade. Envie outro arquivo ou um PDF com texto selecionável.")


def _paginas(paginas: list[str]) -> list[Bloco]:
    return [
        Bloco(texto.strip(), {"pagina": indice})
        for indice, texto in enumerate(paginas, start=1)
        if texto.strip()
    ]


def _rodar(comando: list[str]) -> bytes:
    try:
        resultado = subprocess.run(
            comando, capture_output=True, timeout=PRAZO_FERRAMENTA_S, check=False, stdin=subprocess.DEVNULL
        )
    except (OSError, subprocess.TimeoutExpired):
        return b""
    return resultado.stdout if resultado.returncode == 0 else b""


def _pdftotext(caminho: Path) -> str:
    return _juntar(_paginas(_pdftotext_paginas(caminho)))


def _pdftotext_paginas(caminho: Path) -> list[str]:
    saida = _rodar(["pdftotext", "-enc", "UTF-8", str(caminho), "-"]).decode("utf-8", errors="replace")
    return saida.split("\x0c")


def _ocr_paginas(caminho: Path) -> list[str]:
    with tempfile.TemporaryDirectory() as pasta:
        prefixo = Path(pasta) / "p"
        _rodar(["pdftoppm", "-r", "200", "-l", str(PAGINAS_OCR), "-png", str(caminho), str(prefixo)])
        partes = []
        for imagem in sorted(Path(pasta).glob("p-*.png")):
            saida = _rodar(["tesseract", str(imagem), "stdout", "-l", "por+eng"])
            partes.append(saida.decode("utf-8", errors="replace"))
    return partes


def _docx_blocos(caminho: Path) -> list[Bloco]:
    documento = Document(caminho)
    blocos = [
        Bloco(paragrafo.text.strip(), {"paragrafo": indice})
        for indice, paragrafo in enumerate(documento.paragraphs, start=1)
        if paragrafo.text.strip()
    ]
    for tabela_n, tabela in enumerate(documento.tables, start=1):
        for linha_n, linha in enumerate(tabela.rows, start=1):
            celulas = [celula.text.strip() for celula in linha.cells]
            texto = " | ".join(celula for celula in celulas if celula)
            if texto:
                blocos.append(Bloco(texto, {"tabela": tabela_n, "linha": linha_n}))
    return blocos


def _xlsx_blocos(caminho: Path) -> list[Bloco]:
    planilha = load_workbook(caminho, read_only=True, data_only=True)
    try:
        blocos: list[Bloco] = []
        for aba in planilha.worksheets:
            if aba.title.strip():
                blocos.append(Bloco(aba.title.strip(), {"aba": aba.title}))
            for numero, linha in enumerate(aba.iter_rows(values_only=True), start=1):
                celulas = ["" if valor is None else str(valor).strip() for valor in linha]
                texto = " | ".join(celula for celula in celulas if celula)
                if texto:
                    blocos.append(Bloco(texto, {"aba": aba.title, "linha": numero}))
        return blocos
    finally:
        planilha.close()


def _csv_blocos(caminho: Path) -> list[Bloco]:
    with caminho.open(newline="", encoding="utf-8-sig") as arquivo:
        blocos = []
        for numero, linha in enumerate(csv.reader(arquivo), start=1):
            celulas = [celula.strip() for celula in linha]
            texto = " | ".join(celula for celula in celulas if celula)
            if texto:
                blocos.append(Bloco(texto, {"linha": numero}))
    return blocos


def _texto_blocos(texto: str) -> list[Bloco]:
    return [
        Bloco(linha.strip(), {"linha": numero})
        for numero, linha in enumerate(texto.splitlines(), start=1)
        if linha.strip()
    ]
