"""Áudio do chat (denúncia ou contexto ambíguo): transcrição LOCAL, o áudio não sai da infraestrutura.

O corpo chega cru, vai a um arquivo temporário (apagado sempre) e nada é registrado em log.
"""

import asyncio
import os
import secrets
import tempfile
from pathlib import Path

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse

from midia import ferramentas
from midia.ferramentas import ErroMidia, TempoEsgotado

LIMITE_BYTES = 50 * 1024 * 1024
LIMITE_DURACAO_S = 300
PRAZO_SONDA_S = 15
PRAZO_TRANSCRICAO_S = 240
# Um áudio em curso e até 3 esperando. Acima disso o chat pede para tentar de novo ou escrever.
MAX_FILA = 4

router = APIRouter()
_em_fila = 0


def _autorizar(request: Request) -> None:
    token = os.environ.get("CHATBOT_API_TOKEN", "")
    recebido = request.headers.get("authorization", "")
    if not token or not secrets.compare_digest(recebido.encode(), f"Bearer {token}".encode()):
        raise HTTPException(status_code=401)


class _Grande(Exception):
    pass


async def _gravar(request: Request, destino: Path) -> None:
    if int(request.headers.get("content-length") or 0) > LIMITE_BYTES:
        raise _Grande()
    total = 0
    with destino.open("wb") as arquivo:
        async for parte in request.stream():
            total += len(parte)
            if total > LIMITE_BYTES:
                raise _Grande()
            arquivo.write(parte)
    if total == 0:
        raise ErroMidia("ARQUIVO_INVALIDO")


def _erro(codigo: str, status: int) -> JSONResponse:
    return JSONResponse({"codigo": codigo}, status_code=status)


async def _tratar(request: Request, transcrever: bool, exigir_audio: bool = True):
    global _em_fila
    _autorizar(request)
    if transcrever:
        if _em_fila >= MAX_FILA:
            return _erro("OCUPADO", 503)
        _em_fila += 1
    try:
        with tempfile.TemporaryDirectory(prefix="audio-") as pasta:
            arquivo = Path(pasta) / "entrada"
            try:
                await _gravar(request, arquivo)
                segundos = await asyncio.to_thread(ferramentas.duracao, arquivo, PRAZO_SONDA_S, exigir_audio)
                if segundos is None and exigir_audio:
                    # Duração desconhecida (ffprobe N/A): não dá para garantir os 5 minutos.
                    raise ErroMidia("ARQUIVO_INVALIDO")
                if segundos is not None and segundos > LIMITE_DURACAO_S:
                    return _erro("LONGO", 422)
                if not transcrever:
                    return {"segundos": segundos}
                texto = await asyncio.to_thread(ferramentas.transcrever, arquivo, PRAZO_TRANSCRICAO_S)
                return {"texto": texto}
            except _Grande:
                return _erro("GRANDE", 413)
            except TempoEsgotado:
                return _erro("TEMPO_ESGOTADO", 504)
            except ErroMidia as erro:
                return _erro(erro.codigo, 422)
    finally:
        if transcrever:
            _em_fila -= 1


@router.post("/audio/duracao")
async def duracao(request: Request):
    """Confere que há áudio e a duração. Sem transcrever: serve ao caminho da OpenAI."""
    return await _tratar(request, False)


@router.post("/audio/transcrever")
async def transcrever(request: Request):
    return await _tratar(request, True)


@router.post("/midia/duracao")
async def duracao_da_midia(request: Request):
    """Duração de áudio ou vídeo (o vídeo pode não ter trilha de áudio)."""
    return await _tratar(request, False, False)
