import json
import math
import os
import urllib.error
import urllib.request

from ingestao.erros import ErroIngestao
from ingestao.modelos import MODELOS

LOTE = 32


def gerar_embeddings(textos: list[str], modelo: str) -> list[list[float]]:
    chave = os.environ.get("OPENAI_API_KEY", "").strip()
    if not chave:
        raise ErroIngestao("Defina OPENAI_API_KEY para gerar os embeddings.")

    base = os.environ.get("OPENAI_BASE_URL", "https://api.openai.com/v1").rstrip("/")
    dimensao = MODELOS[modelo]
    vetores: list[list[float]] = []
    for inicio in range(0, len(textos), LOTE):
        lote = textos[inicio : inicio + LOTE]
        vetores.extend(_pedir(base, chave, modelo, lote, dimensao))
    if len(vetores) != len(textos):
        raise ErroIngestao("A resposta de embedding não cobre todos os trechos.")
    return vetores


def _pedir(
    base: str,
    chave: str,
    modelo: str,
    textos: list[str],
    dimensao: int,
) -> list[list[float]]:
    pedido = urllib.request.Request(
        f"{base}/embeddings",
        data=json.dumps({"model": modelo, "input": textos}).encode(),
        headers={
            "Authorization": f"Bearer {chave}",
            "Content-Type": "application/json",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(pedido, timeout=60) as resposta:
            corpo = json.load(resposta)
    except urllib.error.HTTPError as erro:
        raise ErroIngestao("Não foi possível gerar os embeddings.") from erro
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as erro:
        raise ErroIngestao("Não foi possível gerar os embeddings.") from erro

    dados = corpo.get("data") if isinstance(corpo, dict) else None
    if not isinstance(dados, list) or len(dados) != len(textos):
        raise ErroIngestao("A resposta de embedding não cobre todos os trechos.")

    ordenados = sorted(dados, key=lambda item: item.get("index", 0))
    vetores: list[list[float]] = []
    for item in ordenados:
        embedding = item.get("embedding") if isinstance(item, dict) else None
        if not isinstance(embedding, list) or len(embedding) != dimensao:
            raise ErroIngestao("A resposta de embedding veio em dimensão inesperada.")
        if any(not isinstance(valor, (int, float)) or not math.isfinite(valor) for valor in embedding):
            raise ErroIngestao("A resposta de embedding veio em dimensão inesperada.")
        vetores.append([float(valor) for valor in embedding])
    return vetores
