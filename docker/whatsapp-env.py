"""Gera as variáveis administradas pelo Actions para o Compose na VPS."""

import json
import os
import re
import secrets
import subprocess
import sys
from pathlib import Path
from urllib.parse import urlsplit

REPO = "Sir-Aguiar/desafio-final-ficdev"
RAIZ = Path(__file__).resolve().parent.parent
# Só o que ainda falta para o botão "Conectar com a Meta".
ARQUIVOS = {
    "variable": (
        RAIZ / ".env.whatsapp.actions.vars",
        ("WA_META_APP_ID", "WA_META_CONFIG_ID", "WA_GRAPH_VERSION"),
    ),
    "secret": (
        RAIZ / ".env.whatsapp.actions.secrets",
        (
            "WA_META_APP_SECRET",
            "WA_META_STORAGE_KEY",
            "WA_META_REGISTRATION_PIN",
            "WA_PROXY_SHARED_SECRET",
            "BIANO_ROUTE_ADMIN_SECRET",
        ),
    ),
}
# O PIN só é necessário para registrar um número novo na Cloud API.
OPCIONAIS = ("WA_META_REGISTRATION_PIN",)

CHAVES = (
    "WA_PHONE_NUMBER_ID",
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
    # Não é do WhatsApp: usa o mesmo transporte até a VPS. Vazio não entra no arquivo.
    "OPENAI_API_KEY",
)


# Só o arquivo completo substitui o `.env.whatsapp` da VPS (o PIN é opcional).
OBRIGATORIAS = tuple(n for n in CHAVES if n not in OPCIONAIS)


def completo():
    """Sai com 0 se todas as variáveis obrigatórias vieram preenchidas, senão com 1."""
    faltam = [n for n in OBRIGATORIAS if not os.environ.get(n, "")]
    sys.exit(1 if faltam else 0)


def validar(nome, valor):
    if len(valor) > 8192 or any(ord(c) < 32 or ord(c) == 127 for c in valor):
        raise ValueError(f"{nome}: informe um valor sem caracteres de controle.")
    formatos = {
        "WA_PHONE_NUMBER_ID": r"[0-9]{5,30}",
        "WA_META_APP_ID": r"[0-9]{5,32}",
        "WA_META_CONFIG_ID": r"[0-9]{5,32}",
        "WA_META_STORAGE_KEY": r"[0-9a-fA-F]{64}",
        "WA_META_REGISTRATION_PIN": r"[0-9]{6}",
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


def ler(caminho):
    if not caminho.exists():
        sys.exit(f"{caminho.name} não existe. Rode com --init.")
    valores = {}
    for linha in caminho.read_text(encoding="utf-8").splitlines():
        if linha.strip() and not linha.lstrip().startswith("#") and "=" in linha:
            nome, valor = linha.split("=", 1)
            valor = valor.strip()
            if len(valor) > 1 and valor[0] == valor[-1] and valor[0] in "\"'":
                valor = valor[1:-1]
            valores[nome.strip()] = valor
    return valores


def init():
    for caminho, nomes in ARQUIVOS.values():
        atuais = ler(caminho) if caminho.exists() else {}
        novas = []
        for nome in nomes:
            if nome not in atuais:
                chave = secrets.token_hex(32) if nome == "WA_META_STORAGE_KEY" else ""
                novas.append(f"{nome}={chave}\n")
        caminho.touch(mode=0o600)
        texto = caminho.read_text(encoding="utf-8")
        if texto and not texto.endswith("\n"):
            texto += "\n"
        caminho.write_text(texto + "".join(novas), encoding="utf-8")
        print(f"{caminho.name}: pronto")


def check():
    erros, preenchidos = [], []
    for tipo, (caminho, nomes) in ARQUIVOS.items():
        valores = ler(caminho)
        for nome in nomes:
            valor = valores.get(nome, "")
            if not valor:
                if nome not in OPCIONAIS:
                    erros.append(f"{nome}: preencha em {caminho.name}.")
                continue
            try:
                validar(nome, valor)
                preenchidos.append((tipo, nome, valor))
            except ValueError as erro:
                erros.append(str(erro))
    if erros:
        sys.exit("\n".join(erros))
    return preenchidos


def gh(*args, entrada=None):
    return subprocess.run(
        ["gh", *args, "--repo", REPO],
        input=entrada,
        text=True,
        capture_output=True,
        check=True,
    ).stdout


def upload():
    preenchidos = check()
    existentes = {linha.split("\t")[0] for linha in gh("secret", "list").splitlines()}
    for tipo, nome, valor in preenchidos:
        destino = f"DEV_{nome}"
        # Trocar a chave de armazenamento tornaria ilegível o token já salvo.
        if nome == "WA_META_STORAGE_KEY" and destino in existentes:
            print(f"{destino}: já existe, mantido")
            continue
        gh(tipo, "set", destino, entrada=valor)
        print(f"{destino}: enviado como {tipo}")


def gerar():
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


if __name__ == "__main__":
    comandos = {"--init": init, "--check": check, "--upload": upload, "--completo": completo}
    if len(sys.argv) == 1:
        gerar()
    elif len(sys.argv) == 2 and sys.argv[1] in comandos:
        try:
            comandos[sys.argv[1]]()
        except subprocess.CalledProcessError as erro:
            sys.exit(f"gh falhou: {erro.stderr.strip()}")
        if sys.argv[1] == "--check":
            print("Configuração válida.")
    else:
        sys.exit("Uso: whatsapp-env.py [--init | --check | --upload | --completo]")
