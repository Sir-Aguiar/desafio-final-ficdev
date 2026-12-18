"""Chamadas ao backend NestJS (`/chatbot/web/*`) pela rede interna. Nada de regra de negócio aqui."""

import os
from dataclasses import dataclass

import requests

TEMPO_LIMITE_S = 30
TEMPO_LIMITE_ANEXO_S = 60

FALHA_PADRAO = "Sua mensagem continua aqui. Tente enviar de novo."
FALHA_LIMITE = "Muitas mensagens em pouco tempo. Aguarde alguns minutos e tente de novo."
FALHA_ANEXO = "Não consegui enviar o arquivo. Tente de novo ou escreva em texto."
FALHA_AUDIO = "Não consegui enviar o áudio. Tente de novo ou escreva em texto."
TEMPO_LIMITE_AUDIO_S = 330  # transcrição local de até 5 min, mais a fila


class Falha(Exception):
    """O backend não respondeu como esperado. A mensagem é a que o cidadão pode ver."""

    def __init__(self, mensagem: str, reenviar: bool = True):
        super().__init__(mensagem)
        self.mensagem = mensagem
        # Entrada recusada (400) não adianta reenviar igual.
        self.reenviar = reenviar


@dataclass(frozen=True)
class Resposta:
    texto: str
    minuta: bool = False


def _base() -> str:
    return os.environ.get("BACKEND_URL", "http://backend-node:3000").rstrip("/") + "/chatbot/web"


def _cabecalhos(ip: str | None, tipo: str | None = None) -> dict[str, str]:
    # O token só existe no ambiente deste serviço: o navegador nunca o vê.
    cabecalhos = {"Authorization": f"Bearer {os.environ.get('CHATBOT_API_TOKEN', '')}"}
    # O backend só acredita neste cabeçalho porque a chamada vem da rede interna.
    if ip:
        cabecalhos["X-Cidadao-IP"] = ip
    if tipo:
        cabecalhos["Content-Type"] = tipo
    return cabecalhos


def _chamar(
    metodo: str, caminho: str, ip: str | None = None, tempo: int = TEMPO_LIMITE_S, tipo: str | None = None, **opcoes
) -> requests.Response:
    try:
        resposta = requests.request(
            metodo,
            f"{_base()}/{caminho}",
            headers=_cabecalhos(ip, tipo),
            timeout=tempo,
            allow_redirects=False,
            **opcoes,
        )
    except requests.RequestException:
        raise Falha(FALHA_PADRAO) from None
    if resposta.status_code == 429:
        raise Falha(FALHA_LIMITE)
    if resposta.status_code == 400:
        raise Falha("Revise a mensagem e tente de novo.", reenviar=False)
    return resposta


def enviar(sessao: str, mensagem: str, texto: str, ip: str | None = None) -> Resposta:
    resposta = _chamar("POST", "mensagem", ip, json={"sessao": sessao, "mensagem": mensagem, "texto": texto})
    try:
        corpo = resposta.json()
        if resposta.ok and isinstance(corpo.get("resposta"), str):
            return Resposta(corpo["resposta"], corpo.get("minuta") is True)
    except ValueError:
        pass
    raise Falha(FALHA_PADRAO)


def enviar_anexo(
    sessao: str, mensagem: str, categoria: str, conteudo: bytes, ip: str | None = None
) -> tuple[str, bool]:
    """Só repassa o arquivo. O backend confere tipo, tamanho e coleta ativa."""
    resposta = _chamar(
        "POST",
        "anexo",
        ip,
        TEMPO_LIMITE_ANEXO_S,
        tipo="application/octet-stream",
        params={"sessao": sessao, "mensagem": mensagem, "tipo": categoria},
        data=conteudo,
    )
    try:
        corpo = resposta.json()
        if isinstance(corpo.get("resposta"), str):
            return corpo["resposta"], corpo.get("aceito") is True
    except ValueError:
        pass
    raise Falha(FALHA_ANEXO)


def enviar_audio(
    sessao: str, mensagem: str, conteudo: bytes, ip: str | None = None
) -> tuple[str, str | None, bool]:
    """Devolve (resposta, texto entendido do áudio ou None se não foi lido, há minuta). O backend decide o motor."""
    resposta = _chamar(
        "POST",
        "audio",
        ip,
        TEMPO_LIMITE_AUDIO_S,
        tipo="application/octet-stream",
        params={"sessao": sessao, "mensagem": mensagem},
        data=conteudo,
    )
    try:
        corpo = resposta.json()
        if isinstance(corpo.get("resposta"), str):
            transcricao = corpo.get("transcricao")
            return (
                corpo["resposta"],
                transcricao if isinstance(transcricao, str) and corpo.get("aceito") is True else None,
                corpo.get("minuta") is True,
            )
    except ValueError:
        pass
    raise Falha(FALHA_AUDIO)


def apagar(sessao: str) -> None:
    try:
        _chamar("POST", "apagar", json={"sessao": sessao})
    except Falha:
        pass  # O servidor também descarta sozinho em 10 minutos.


def minuta(sessao: str) -> bytes | None:
    try:
        resposta = _chamar("GET", "minuta", params={"sessao": sessao})
    except Falha:
        return None
    return resposta.content if resposta.ok else None
