"""Funções puras da tela: sem Streamlit e sem rede, fáceis de testar."""

import ipaddress
import re
import uuid

MAXIMO_TEXTO = 4000
MAXIMO_HISTORICO = 30
INATIVIDADE_MS = 10 * 60 * 1000
MAXIMO_ANEXO_BYTES = 50 * 1024 * 1024
ANEXO_ENVIADO = "Anexo enviado"
CATEGORIAS = {"image": "IMAGEM", "audio": "AUDIO", "video": "VIDEO"}
EXTENSOES = ["jpg", "jpeg", "png", "webp", "mp3", "wav", "ogg", "m4a", "amr", "mp4", "webm", "3gp"]


def nova_sessao() -> str:
    return str(uuid.uuid4())


def categoria_do_anexo(tipo_mime: str | None) -> str | None:
    return CATEGORIAS.get((tipo_mime or "").split("/")[0])


def exibivel(texto: str) -> str:
    """Quebras de linha preservadas; o Streamlit nunca interpreta HTML (sem `unsafe_allow_html`)."""
    return texto.replace("\r\n", "\n").replace("\n", "  \n")


def tem_protocolo(texto: str) -> bool:
    return re.search(r"MT-[0-9A-Z]+", texto) is not None


def ip_do_cidadao(cabecalhos) -> str | None:
    """IP real repassado pelo proxy (X-Real-IP, ou o primeiro de X-Forwarded-For). Só IP válido."""
    candidato = cabecalhos.get("X-Real-IP") or (cabecalhos.get("X-Forwarded-For") or "").split(",")[0]
    try:
        return str(ipaddress.ip_address(candidato.strip()))
    except ValueError:
        return None


def historico_valido(dado) -> tuple[str, list[dict]] | None:
    """Confere o que veio do navegador: UUID v4 e só texto, no máximo 30 mensagens."""
    if not isinstance(dado, dict) or not isinstance(dado.get("mensagens"), list):
        return None
    try:
        sid = uuid.UUID(str(dado.get("sid")))
    except ValueError:
        return None
    if sid.version != 4:
        return None
    mensagens = [
        {"a": m["a"], "t": m["t"][:4096], "m": m.get("m") is True}
        for m in dado["mensagens"]
        if isinstance(m, dict) and m.get("a") in ("c", "r") and isinstance(m.get("t"), str)
    ]
    return (str(sid), mensagens[-MAXIMO_HISTORICO:]) if mensagens else None
