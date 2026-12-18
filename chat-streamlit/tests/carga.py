"""Teste de carga leve do chat (F-51). Não faz parte da suíte: roda à mão contra um Streamlit no ar.

    python tests/carga.py --pid <PID do servidor> [--url http://127.0.0.1:8501] [--sessoes 10] [--upload-mb 50]

Abre N sessões de websocket (como N abas), roda o script de cada uma e mede a memória residente (RSS)
do processo do servidor em repouso, com as sessões abertas e depois de um upload. Só dados fictícios;
o servidor precisa estar iniciado como no contêiner (`python servidor.py`, caminho base `/chat`).
Sem bibliotecas extras: usa o Tornado e os protobufs que o próprio Streamlit já instala.
"""

import argparse
import asyncio
import os
import uuid
from urllib.request import Request, urlopen

import tornado.httpclient
import tornado.websocket
from streamlit.proto.BackMsg_pb2 import BackMsg
from streamlit.proto.ForwardMsg_pb2 import ForwardMsg


def rss_mb(pid: int) -> float:
    with open(f"/proc/{pid}/status", encoding="ascii") as arquivo:
        for linha in arquivo:
            if linha.startswith("VmRSS:"):
                return int(linha.split()[1]) / 1024
    raise RuntimeError("VmRSS não encontrado")


def xsrf(url: str) -> str:
    resposta = urlopen(f"{url}/chat/_stcore/health", timeout=5)
    for cabecalho in resposta.headers.get_all("Set-Cookie") or []:
        if cabecalho.startswith("_streamlit_xsrf="):
            return cabecalho.split(";")[0].split("=", 1)[1]
    return ""


async def abrir_sessao(url: str, token: str):
    destino = url.replace("http", "ws", 1) + "/chat/_stcore/stream"
    pedido = tornado.httpclient.HTTPRequest(destino, headers={"Cookie": f"_streamlit_xsrf={token}"})
    ws = await tornado.websocket.websocket_connect(pedido, subprotocols=["streamlit", token])
    mensagem = BackMsg()
    mensagem.rerun_script.query_string = ""
    await ws.write_message(mensagem.SerializeToString(), binary=True)
    sessao = None
    for _ in range(40):
        bruto = await asyncio.wait_for(ws.read_message(), 20)
        if bruto is None:
            break
        encaminhada = ForwardMsg()
        encaminhada.ParseFromString(bruto)
        if encaminhada.WhichOneof("type") == "new_session":
            sessao = encaminhada.new_session.initialize.session_id
        if encaminhada.WhichOneof("type") == "script_finished":
            break
    return ws, sessao


def enviar_arquivo(url: str, token: str, sessao: str, megabytes: int) -> int:
    limite = "----carga"
    corpo = (
        f'--{limite}\r\nContent-Disposition: form-data; name="file"; filename="a.wav"\r\n'
        "Content-Type: audio/wav\r\n\r\n"
    ).encode() + os.urandom(1024) * (megabytes * 1024) + f"\r\n--{limite}--\r\n".encode()
    pedido = Request(
        f"{url}/chat/_stcore/upload_file/{sessao}/{uuid.uuid4()}",
        data=corpo,
        method="PUT",
        headers={
            "Content-Type": f"multipart/form-data; boundary={limite}",
            "X-Xsrftoken": token,
            "Cookie": f"_streamlit_xsrf={token}",
        },
    )
    return urlopen(pedido, timeout=120).status


async def principal(args) -> None:
    token = xsrf(args.url)
    print(f"repouso: {rss_mb(args.pid):.0f} MB")
    sessoes = [await abrir_sessao(args.url, token) for _ in range(args.sessoes)]
    await asyncio.sleep(3)
    print(f"{sum(1 for _, s in sessoes if s)} de {args.sessoes} sessoes com script rodado: {rss_mb(args.pid):.0f} MB")
    if args.upload_mb:
        status = await asyncio.to_thread(enviar_arquivo, args.url, token, sessoes[0][1], args.upload_mb)
        await asyncio.sleep(2)
        print(f"upload de {args.upload_mb} MB (HTTP {status}): {rss_mb(args.pid):.0f} MB")
    for ws, _ in sessoes:
        ws.close()
    await asyncio.sleep(5)
    print(f"sessoes fechadas: {rss_mb(args.pid):.0f} MB")


if __name__ == "__main__":
    analisador = argparse.ArgumentParser()
    analisador.add_argument("--pid", type=int, required=True)
    analisador.add_argument("--url", default="http://127.0.0.1:8501")
    analisador.add_argument("--sessoes", type=int, default=10)
    analisador.add_argument("--upload-mb", type=int, default=0)
    asyncio.run(principal(analisador.parse_args()))
