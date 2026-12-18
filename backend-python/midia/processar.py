import logging
import os
import tempfile
import time
from pathlib import Path
from types import ModuleType

import psycopg

from midia import ferramentas as reais
from midia.ferramentas import ErroMidia, TempoEsgotado

logger = logging.getLogger("uvicorn.error")

# F-16: 3 min por imagem e 15 min por áudio ou vídeo.
LIMITE_IMAGEM_S = 180
LIMITE_AUDIO_VIDEO_S = 900
# Vídeo que estourou segue como evidência e é refeito quando a fila está vazia.
LIMITE_SEGUNDO_PLANO_S = 1800

# Mesmo limite do chat: 5 minutos por áudio ou vídeo.
LIMITE_DURACAO_S = 300

PENDENTE = ("RECEBIDO", "EM_PROCESSAMENTO")


def conectar() -> psycopg.Connection:
    return psycopg.connect("", connect_timeout=5)


def caminho_do_anexo(chave: str) -> Path:
    base = Path(os.environ.get("ANEXOS_DIR", "")).resolve()
    destino = (base / chave).resolve()
    if "\0" in chave or not str(destino).startswith(str(base) + os.sep) or not destino.is_file():
        raise ErroMidia("ARQUIVO_AUSENTE")
    return destino


def _imagem(caminho: Path, ferramentas: ModuleType, prazo: float) -> str:
    return ferramentas.ocr(caminho, prazo)


def _audio(caminho: Path, ferramentas: ModuleType, prazo: float) -> str:
    return ferramentas.transcrever(caminho, prazo)


def _video(caminho: Path, ferramentas: ModuleType, prazo: float) -> str:
    """Fala e texto na tela, um depois do outro (uma tarefa pesada por vez)."""
    limite = time.monotonic() + prazo
    restante = lambda: limite - time.monotonic()
    partes: list[str] = []
    with tempfile.TemporaryDirectory() as pasta:
        trabalho = Path(pasta)
        # Sem trilha de áudio não é falha: só os quadros são lidos.
        if ferramentas.tem_audio(caminho, restante()):
            wav = trabalho / "audio.wav"
            ferramentas.extrair_audio(caminho, wav, restante())
            fala = ferramentas.transcrever(wav, restante())
            if fala:
                partes.append(f"[Fala] {fala}")
        for numero, quadro in enumerate(ferramentas.quadros(caminho, trabalho, restante()), 1):
            texto = ferramentas.ocr(quadro, restante())
            if texto:
                partes.append(f"[Quadro {numero}] {texto}")
    return "\n".join(partes)


LEITORES = {"IMAGEM": (_imagem, LIMITE_IMAGEM_S), "AUDIO": (_audio, LIMITE_AUDIO_VIDEO_S), "VIDEO": (_video, LIMITE_AUDIO_VIDEO_S)}

ATUALIZAR = """
UPDATE operacao."Anexo"
   SET estado = %s, "textoExtraido" = %s, detalhe = %s, "processadoEm" = now()
 WHERE id = %s AND "excluidoEm" IS NULL
"""


def processar(
    anexo_id: str,
    *,
    segundo_plano: bool = False,
    abrir=conectar,
    ferramentas: ModuleType = reais,
) -> str:
    """Lê um anexo e grava o resultado. Devolve o estado final. Nunca registra o conteúdo."""
    with abrir() as conexao:
        linha = conexao.execute(
            'SELECT tipo, "chaveArquivo", estado, detalhe FROM operacao."Anexo" WHERE id = %s AND "excluidoEm" IS NULL',
            (anexo_id,),
        ).fetchone()
        if not linha:
            return "IGNORADO"
        tipo, chave, estado, _ = linha
        # Reentrega de algo já pronto não refaz nem duplica; só o reprocesso volta a RECEBIDO.
        if estado not in PENDENTE and not (segundo_plano and estado == "EVIDENCIA"):
            return "IGNORADO"
        if not segundo_plano:
            conexao.execute('UPDATE operacao."Anexo" SET estado = \'EM_PROCESSAMENTO\' WHERE id = %s', (anexo_id,))
        else:
            conexao.execute('UPDATE operacao."Anexo" SET detalhe = \'EM_SEGUNDO_PLANO\' WHERE id = %s', (anexo_id,))

    ler, limite = LEITORES[tipo]
    novo_estado, texto, detalhe = "FALHOU", None, None
    try:
        caminho = caminho_do_anexo(chave)
        if tipo in ("AUDIO", "VIDEO"):
            segundos = ferramentas.duracao(caminho, 30, exigir_audio=False)
            if segundos is not None and segundos > LIMITE_DURACAO_S:
                # O original continua com o gestor; nada é lido.
                raise ErroMidia("MUITO_LONGO")
        resultado = ler(caminho, ferramentas, LIMITE_SEGUNDO_PLANO_S if segundo_plano else limite)
        novo_estado, texto = ("PROCESSADO", resultado) if resultado else ("SEM_TEXTO", None)
    except TempoEsgotado:
        # Vídeo vira evidência com análise em segundo plano; o resto pode ser reprocessado pelo gestor.
        novo_estado = "EVIDENCIA" if tipo == "VIDEO" else "FALHOU"
        detalhe = "TEMPO_ESGOTADO_FINAL" if segundo_plano else "TEMPO_ESGOTADO"
    except ErroMidia as erro:
        detalhe = erro.codigo
    except Exception as erro:  # noqa: BLE001 - só este anexo falha
        logger.warning("Falha ao ler anexo %s (%s).", anexo_id, type(erro).__name__)
        detalhe = "ERRO_INESPERADO"

    with abrir() as conexao:
        conexao.execute(ATUALIZAR, (novo_estado, texto, detalhe, anexo_id))
    logger.info("Anexo %s: %s.", anexo_id, novo_estado)
    return novo_estado


def proximo_pendente(*, abrir=conectar) -> str | None:
    """Anexo guardado sem passar pela fila (Redis fora) ou preso por queda do serviço."""
    with abrir() as conexao:
        linha = conexao.execute(
            """SELECT id FROM operacao."Anexo"
                WHERE estado IN ('RECEBIDO', 'EM_PROCESSAMENTO') AND "excluidoEm" IS NULL
                  AND "recebidoEm" < now() - interval '2 minutes'
                ORDER BY "recebidoEm" LIMIT 1"""
        ).fetchone()
    return str(linha[0]) if linha else None


def proximo_em_segundo_plano(*, abrir=conectar) -> str | None:
    with abrir() as conexao:
        linha = conexao.execute(
            """SELECT id FROM operacao."Anexo"
                WHERE estado = 'EVIDENCIA' AND detalhe = 'TEMPO_ESGOTADO' AND "excluidoEm" IS NULL
                ORDER BY "recebidoEm" LIMIT 1"""
        ).fetchone()
    return str(linha[0]) if linha else None


def retomar_segundo_plano(*, abrir=conectar) -> int:
    """M-2: o consumidor é único; ao iniciar, nada está rodando em segundo plano.

    Vídeo marcado EM_SEGUNDO_PLANO por um serviço que caiu volta à fila de segundo plano.
    """
    with abrir() as conexao:
        return conexao.execute(
            """UPDATE operacao."Anexo" SET detalhe = 'TEMPO_ESGOTADO'
                WHERE estado = 'EVIDENCIA' AND detalhe = 'EM_SEGUNDO_PLANO' AND "excluidoEm" IS NULL"""
        ).rowcount
