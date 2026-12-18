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
EXTENSOES = ["jpg", "jpeg", "png", "webp", "mp3", "wav", "ogg", "m4a", "mp4", "webm", "3gp"]


# Candidato a CPF (mesmo regex do backend `mascarar.ts`): 11 dígitos, com ponto, hífen ou espaço opcionais.
_CANDIDATO_CPF = re.compile(r"(?<!\d)\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}(?!\d)")
_FORMATO_CPF = re.compile(r"\d{3}[.\s-]?\d{3}[.\s-]?\d{3}[.\s-]?\d{2}")
CPF_OCULTO = "[CPF]"


def cpf_valido(texto: str) -> bool:
    """Mesma regra do backend (docs/contrato-cpf.md): 11 dígitos, não repetidos, verificadores certos."""
    if not _FORMATO_CPF.fullmatch(texto.strip()):
        return False
    d = [int(c) for c in re.sub(r"\D", "", texto)]
    if len(d) != 11 or len(set(d)) == 1:
        return False
    d9 = (sum(d[i] * (10 - i) for i in range(9)) * 10 % 11) % 10
    d10 = (sum(d[i] * (11 - i) for i in range(10)) * 10 % 11) % 10
    return d[9] == d9 and d[10] == d10


def mascarar_cpf(texto: str) -> str:
    """CPF válido vira ***.***.***-NN; candidato que não fecha (dúvida) vira [CPF]. Nunca devolve o número."""

    def trocar(m: re.Match) -> str:
        digitos = re.sub(r"\D", "", m.group(0))
        return f"***.***.***-{digitos[9:]}" if cpf_valido(digitos) else CPF_OCULTO

    return _CANDIDATO_CPF.sub(trocar, texto)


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
        {"a": m["a"], "t": mascarar_cpf(m["t"][:4096]), "m": m.get("m") is True}
        for m in dado["mensagens"]
        if isinstance(m, dict) and m.get("a") in ("c", "r") and isinstance(m.get("t"), str)
    ]
    return (str(sid), mensagens[-MAXIMO_HISTORICO:]) if mensagens else None
