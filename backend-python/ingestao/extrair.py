import csv
import re
import subprocess
import tempfile
from pathlib import Path

from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from openpyxl import load_workbook
from pypdf import PdfReader
from pypdf.errors import PdfReadError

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


def _pdf(caminho: Path) -> str:
    leitor = PdfReader(caminho)
    if leitor.is_encrypted:
        raise ErroIngestao("O PDF está protegido por senha.")
    # 1) pypdf; 2) poppler (pdftotext, UTF-8); 3) OCR. Só texto que passa na validação segue.
    for metodo in (
        lambda: "\n\n".join((pagina.extract_text() or "") for pagina in leitor.pages),
        lambda: _pdftotext(caminho),
        lambda: _ocr_pdf(caminho),
    ):
        texto = metodo()
        if texto_legivel(texto):
            return texto
    raise ErroIngestao("Não foi possível ler o texto do PDF com qualidade. Envie outro arquivo ou um PDF com texto selecionável.")


def _rodar(comando: list[str]) -> bytes:
    try:
        resultado = subprocess.run(
            comando, capture_output=True, timeout=PRAZO_FERRAMENTA_S, check=False, stdin=subprocess.DEVNULL
        )
    except (OSError, subprocess.TimeoutExpired):
        return b""
    return resultado.stdout if resultado.returncode == 0 else b""


def _pdftotext(caminho: Path) -> str:
    saida = _rodar(["pdftotext", "-enc", "UTF-8", str(caminho), "-"]).decode("utf-8", errors="replace")
    return saida.replace("\x0c", "\n\n")  # quebra de página do pdftotext


def _ocr_pdf(caminho: Path) -> str:
    with tempfile.TemporaryDirectory() as pasta:
        prefixo = Path(pasta) / "p"
        _rodar(["pdftoppm", "-r", "200", "-l", str(PAGINAS_OCR), "-png", str(caminho), str(prefixo)])
        partes = []
        for imagem in sorted(Path(pasta).glob("p-*.png")):
            saida = _rodar(["tesseract", str(imagem), "stdout", "-l", "por+eng"])
            partes.append(saida.decode("utf-8", errors="replace"))
    return "\n\n".join(partes)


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
