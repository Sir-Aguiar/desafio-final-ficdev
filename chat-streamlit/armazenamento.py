"""Ponte com o localStorage do navegador (componente em `componente/`). Mesma origem do portal."""

from pathlib import Path

import streamlit.components.v1 as components

_componente = components.declare_component("armazenamento", path=str(Path(__file__).parent / "componente"))


def ler() -> dict | None:
    """`None` até o navegador responder; depois `{"bloqueado": bool, "dado": {...} | None}`."""
    return _componente(modo="ler", key="armazenamento_ler", default=None)


def gravar(sessao: dict | None) -> None:
    _componente(modo="gravar", sessao=sessao, key="armazenamento_gravar", default=None)
