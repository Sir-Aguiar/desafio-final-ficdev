"""Ferramentas pesadas, sempre em subprocesso: o prazo mata a ferramenta e libera a memória."""
import json
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path

LIMITE_TEXTO = 20_000
# Um quadro a cada 5 s, no máximo 12 (F-13).
INTERVALO_QUADROS_S = 5
MAX_QUADROS = 12
MAX_PIXELS = 50_000_000
# Uma transcrição por vez no processo: o contêiner tem 1 GB e o Whisper é o maior consumidor.
_TRAVA_WHISPER = threading.Lock()


class ErroMidia(Exception):
    """Falha só deste anexo. `codigo` é curto e nunca cita o conteúdo."""

    def __init__(self, codigo: str):
        super().__init__(codigo)
        self.codigo = codigo


class TempoEsgotado(ErroMidia):
    def __init__(self):
        super().__init__("TEMPO_ESGOTADO")


def _rodar(comando: list[str], prazo: float) -> subprocess.CompletedProcess:
    if prazo <= 0:
        raise TempoEsgotado()
    try:
        return subprocess.run(
            comando,
            capture_output=True,
            timeout=prazo,
            check=False,
            stdin=subprocess.DEVNULL,
        )
    except subprocess.TimeoutExpired as erro:
        raise TempoEsgotado() from erro
    except OSError as erro:
        raise ErroMidia("FERRAMENTA_INDISPONIVEL") from erro


def limpar(texto: str) -> str:
    return " ".join(texto.split())[:LIMITE_TEXTO]


def ocr(caminho: Path, prazo: float) -> str:
    """Lê o texto de uma imagem. Imagem corrompida vira ARQUIVO_INVALIDO."""
    from PIL import Image, ImageOps, UnidentifiedImageError

    Image.MAX_IMAGE_PIXELS = MAX_PIXELS
    with tempfile.TemporaryDirectory() as pasta:
        normal = Path(pasta) / "entrada.png"
        try:
            with Image.open(caminho) as imagem:
                imagem.load()
                ImageOps.exif_transpose(imagem).convert("RGB").save(normal)
        except (UnidentifiedImageError, OSError, Image.DecompressionBombError, ValueError) as erro:
            raise ErroMidia("ARQUIVO_INVALIDO") from erro
        saida = _rodar(["tesseract", str(normal), "stdout", "-l", "por+eng"], prazo)
    if saida.returncode != 0:
        raise ErroMidia("FERRAMENTA_FALHOU")
    return limpar(saida.stdout.decode("utf-8", errors="replace"))


def transcrever(caminho: Path, prazo: float) -> str:
    """Whisper local em subprocesso (faster-whisper, modelo `base` por padrão)."""
    inicio = time.monotonic()
    if not _TRAVA_WHISPER.acquire(timeout=max(prazo, 0)):
        raise TempoEsgotado()
    try:
        saida = _rodar([sys.executable, "-m", "midia.transcrever", str(caminho)], prazo - (time.monotonic() - inicio))
    finally:
        _TRAVA_WHISPER.release()
    if saida.returncode != 0:
        raise ErroMidia("FERRAMENTA_FALHOU")
    try:
        return limpar(str(json.loads(saida.stdout)["texto"]))
    except (ValueError, KeyError) as erro:
        raise ErroMidia("FERRAMENTA_FALHOU") from erro


def duracao(caminho: Path, prazo: float, exigir_audio: bool = True) -> float | None:
    """Duração em segundos. Ilegível (ou, se exigido, sem trilha de áudio) vira ARQUIVO_INVALIDO."""
    if exigir_audio and not tem_audio(caminho, prazo):
        raise ErroMidia("ARQUIVO_INVALIDO")
    saida = _rodar(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(caminho)], prazo
    )
    if saida.returncode != 0:
        raise ErroMidia("ARQUIVO_INVALIDO")
    try:
        valor = float(saida.stdout.decode("ascii", errors="ignore").strip())
    except ValueError:
        return None
    return valor if valor >= 0 else None


def tem_audio(caminho: Path, prazo: float) -> bool:
    saida = _rodar(
        ["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", str(caminho)],
        prazo,
    )
    if saida.returncode != 0:
        raise ErroMidia("ARQUIVO_INVALIDO")
    return bool(saida.stdout.strip())


def extrair_audio(video: Path, destino: Path, prazo: float) -> None:
    saida = _rodar(
        ["ffmpeg", "-nostdin", "-v", "error", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000", "-y", str(destino)],
        prazo,
    )
    if saida.returncode != 0:
        raise ErroMidia("ARQUIVO_INVALIDO")


def quadros(video: Path, pasta: Path, prazo: float) -> list[Path]:
    saida = _rodar(
        [
            "ffmpeg", "-nostdin", "-v", "error", "-i", str(video),
            "-vf", f"fps=1/{INTERVALO_QUADROS_S},scale='min(1280,iw)':-2",
            "-frames:v", str(MAX_QUADROS), "-y", str(pasta / "q%02d.png"),
        ],
        prazo,
    )
    if saida.returncode != 0:
        raise ErroMidia("ARQUIVO_INVALIDO")
    return sorted(pasta.glob("q*.png"))
