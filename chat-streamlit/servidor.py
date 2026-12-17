"""Sobe o Streamlit com `frame-ancestors 'self'` em toda resposta: só o portal do mesmo host embute o chat.

O Streamlit não tem opção para esse cabeçalho e o proxy da VPS fica fora do repositório.
Corpo da aplicação em `app.py`.
"""

import sys

import tornado.web
from streamlit.web import cli

_padrao = tornado.web.RequestHandler.set_default_headers


def _com_frame_ancestors(self: tornado.web.RequestHandler) -> None:
    _padrao(self)
    self.set_header("Content-Security-Policy", "frame-ancestors 'self'")
    self.set_header("Referrer-Policy", "same-origin")


tornado.web.RequestHandler.set_default_headers = _com_frame_ancestors

if __name__ == "__main__":
    sys.argv = ["streamlit", "run", "app.py", *sys.argv[1:]]
    cli.main()
