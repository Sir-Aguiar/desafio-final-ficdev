"""Gera as variáveis administradas pelo Actions para o Compose na VPS."""

import json
import os
import re
import sys
from urllib.parse import urlsplit

CHAVES = (
    "WA_PHONE_NUMBER_ID",
    "WA_TEST_NUMBERS",
    "WA_META_ACCESS_TOKEN",
    "WA_META_APP_ID",
    "WA_META_CONFIG_ID",
    "WA_META_APP_SECRET",
    "WA_META_STORAGE_KEY",
    "WA_META_REGISTRATION_PIN",
    "WA_PROXY_SHARED_SECRET",
    "WA_GRAPH_VERSION",
    "WA_PUBLIC_WEBHOOK_URL",
    "WA_VERIFY_TOKEN",
    "WA_SESSION_SECRET",
    "WA_N8N_HEADER_KEY",
    "WA_N8N_WEBHOOK_URL",
    "BIANO_ROUTE_ADMIN_URL",
    "BIANO_ROUTE_ADMIN_SECRET",
)


def validar(nome, valor):
    if len(valor) > 8192 or any(ord(c) < 32 or ord(c) == 127 for c in valor):
        raise ValueError(f"{nome}: informe um valor sem caracteres de controle.")
    formatos = {
        "WA_PHONE_NUMBER_ID": r"[0-9]{5,30}",
        "WA_META_APP_ID": r"[0-9]{5,32}",
        "WA_META_CONFIG_ID": r"[0-9]{5,32}",
        "WA_META_STORAGE_KEY": r"[0-9a-fA-F]{64}",
        "WA_META_REGISTRATION_PIN": r"[0-9]{6}",
        "WA_TEST_NUMBERS": r"[0-9]{8,15}(, *[0-9]{8,15})*",
        "WA_GRAPH_VERSION": r"v[0-9]{1,3}\.[0-9]{1,3}",
    }
    if nome in formatos and not re.fullmatch(formatos[nome], valor):
        raise ValueError(f"{nome}: formato inválido.")
    if nome == "WA_SESSION_SECRET" and len(valor) < 32:
        raise ValueError(f"{nome}: informe pelo menos 32 caracteres.")
    if nome in ("WA_PUBLIC_WEBHOOK_URL", "BIANO_ROUTE_ADMIN_URL", "WA_N8N_WEBHOOK_URL"):
        try:
            url = urlsplit(valor)
            valido = (
                url.scheme in (("http", "https") if nome == "WA_N8N_WEBHOOK_URL" else ("https",))
                and bool(url.hostname)
                and url.username is None
                and not url.query
                and not url.fragment
                and not any(c.isspace() for c in valor)
            )
        except ValueError:
            valido = False
        if not valido:
            raise ValueError(f"{nome}: URL inválida ou com credenciais, query ou fragmento.")


try:
    linhas = []
    for nome in CHAVES:
        valor = os.environ.get(nome, "")
        if not valor:
            continue
        validar(nome, valor)
        serializado = json.dumps(valor.replace("$", "$$"), ensure_ascii=False)
        linhas.append(f"{nome}={serializado}")
    sys.stdout.write("\n".join(linhas) + "\n")
except ValueError as erro:
    sys.exit(str(erro))
