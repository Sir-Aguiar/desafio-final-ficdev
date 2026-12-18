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


# Mesmo algoritmo de backend/src/modules/ia/mascarar.ts e do WF-06 (tabela: backend/src/modules/titular/cpf-casos.json):
# grupos de dígitos vizinhos, ligados por 1 a 4 separadores (espaço, ponto, vírgula, ponto e vírgula, barra, barra
# vertical, +, hífen, travessão, sublinhado, quebra de linha), que somam 11 dígitos. Protocolo MT- e telefone (2+5+4, 2+4+5, 2+9) não são CPF.
_SEPARADOR_CPF = re.compile(r"[\s.,;|+/\\_\-\u2010-\u2015\u2212]{1,4}")
_FORMA_TELEFONE = [[2, 5, 4], [2, 4, 5], [2, 9]]
_PROTOCOLO_ANTES = re.compile(r"\bMT-$", re.IGNORECASE)
_FORMATO_CPF = re.compile(r"[0-9]{3}[.\s-]?[0-9]{3}[.\s-]?[0-9]{3}[.\s-]?[0-9]{2}")
CPF_OCULTO = "[CPF]"


def cpf_valido(texto: str) -> bool:
    """Mesma regra do backend (docs/contrato-cpf.md): 11 dígitos, não repetidos, verificadores certos."""
    if not _FORMATO_CPF.fullmatch(texto.strip()):
        return False
    d = [int(c) for c in re.sub(r"[^0-9]", "", texto)]
    if len(d) != 11 or len(set(d)) == 1:
        return False
    d9 = (sum(d[i] * (10 - i) for i in range(9)) * 10 % 11) % 10
    d10 = (sum(d[i] * (11 - i) for i in range(10)) * 10 % 11) % 10
    return d[9] == d9 and d[10] == d10


def _correntes(texto: str) -> list[list[re.Match]]:
    resultado: list[list[re.Match]] = []
    atual: list[re.Match] = []
    for m in re.finditer(r"[0-9]+", texto):
        if atual and not _SEPARADOR_CPF.fullmatch(texto[atual[-1].end():m.start()]):
            resultado.append(atual)
            atual = []
        atual.append(m)
    if atual:
        resultado.append(atual)
    return resultado


def _para_ascii(texto: str) -> str:
    """Largura total vira ASCII e largura zero vira espaço, no mesmo tamanho (os índices valem nos dois textos)."""
    texto = "".join(chr(ord(c) - 0xFEE0) if "\uff01" <= c <= "\uff5e" else c for c in texto)
    return re.sub("[\u200b-\u200d\u2060\ufeff]", " ", texto)


def mascarar_cpf(original: str) -> str:
    """CPF válido vira ***.***.***-NN; na dúvida (3+3+3+2 ou 11 dígitos que não fecham) vira [CPF]."""
    texto = _para_ascii(original)
    trocas: list[tuple[int, int, str]] = []
    for corrente in _correntes(texto):
        if _PROTOCOLO_ANTES.search(texto[: corrente[0].start()]):
            continue
        i = 0
        while i < len(corrente):
            soma = 0
            fim = None
            for j in range(i, len(corrente)):
                soma += len(corrente[j].group())
                if soma >= 11:
                    fim = j if soma == 11 else None
                    break
            if fim is None:
                i += 1
                continue
            grupos = corrente[i : fim + 1]
            tamanhos = [len(g.group()) for g in grupos]
            digitos = "".join(g.group() for g in grupos)
            if tamanhos in _FORMA_TELEFONE:
                i += 1
            elif cpf_valido(digitos):
                trocas.append((grupos[0].start(), grupos[-1].end(), f"***.***.***-{digitos[9:]}"))
                i = fim + 1
            elif tamanhos in ([3, 3, 3, 2], [11]):
                trocas.append((grupos[0].start(), grupos[-1].end(), CPF_OCULTO))
                i = fim + 1
            else:
                i += 1
    for inicio, fim, troca in reversed(trocas):
        original = original[:inicio] + troca + original[fim:]
    return original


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
