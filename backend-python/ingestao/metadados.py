import re
import uuid
from dataclasses import dataclass
from datetime import date

from ingestao.erros import ErroIngestao
from ingestao.modelos import MODELOS

_DATA_BR = re.compile(r"^(\d{2})/(\d{2})/(\d{4})$")
_DATA_ISO = re.compile(r"^(\d{4})-(\d{2})-(\d{2})$")


@dataclass(frozen=True)
class Metadados:
    titulo: str
    tipo: str
    modelo_embedding: str
    servico_id: str | None
    documento_id: str | None
    descricao: str | None
    autor: str | None
    inicio_vigencia: date | None
    fim_vigencia: date | None
    tags: list[str]
    origem: dict


def normalizar(bruto: dict) -> Metadados:
    if not isinstance(bruto, dict):
        raise ErroIngestao("Envie os metadados como um objeto JSON.")

    titulo = _texto(bruto.get("titulo"))
    tipo = _texto(bruto.get("tipo"))
    if not titulo:
        raise ErroIngestao("Informe o título.")
    if not tipo:
        raise ErroIngestao("Informe o tipo.")

    modelo = _texto(bruto.get("modeloEmbedding", bruto.get("modelo")))
    if not modelo:
        modelo = "text-embedding-3-small"
    if modelo not in MODELOS:
        raise ErroIngestao("Escolha o modelo de embedding.")

    inicio = _data(bruto.get("inicioVigencia"), "início de vigência")
    fim = _data(bruto.get("fimVigencia"), "fim de vigência")
    if inicio and fim and fim < inicio:
        raise ErroIngestao(
            "Informe um fim de vigência igual ou posterior ao início."
        )

    return Metadados(
        titulo=titulo,
        tipo=tipo,
        modelo_embedding=modelo,
        servico_id=_uuid(bruto.get("servicoId", bruto.get("servico")), "serviço"),
        documento_id=_uuid(bruto.get("documentoId"), "documento"),
        descricao=_opcional(bruto.get("descricao")),
        autor=_opcional(bruto.get("autor")),
        inicio_vigencia=inicio,
        fim_vigencia=fim,
        tags=_tags(bruto.get("tags")),
        origem=bruto,
    )


def _texto(valor: object) -> str:
    if valor is None:
        return ""
    if not isinstance(valor, str):
        raise ErroIngestao("Envie os campos de texto como texto.")
    return valor.strip()


def _opcional(valor: object) -> str | None:
    texto = _texto(valor)
    return texto or None


def _uuid(valor: object, nome: str) -> str | None:
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str):
        raise ErroIngestao(f"Informe o {nome} como identificador.")
    try:
        return str(uuid.UUID(valor.strip()))
    except ValueError as erro:
        raise ErroIngestao(f"Informe o {nome} como identificador.") from erro


def _data(valor: object, nome: str) -> date | None:
    if valor is None or valor == "":
        return None
    if not isinstance(valor, str):
        raise ErroIngestao(f"Informe o {nome} como data.")
    texto = valor.strip()
    if not texto:
        return None

    br = _DATA_BR.fullmatch(texto)
    iso = _DATA_ISO.fullmatch(texto)
    if br:
        dia, mes, ano = (int(br.group(i)) for i in (1, 2, 3))
    elif iso:
        ano, mes, dia = (int(iso.group(i)) for i in (1, 2, 3))
    else:
        raise ErroIngestao(
            "Informe a data como dia/mês/ano ou ano-mês-dia, como 10/12/2026."
        )

    try:
        return date(ano, mes, dia)
    except ValueError as erro:
        raise ErroIngestao(
            "Informe a data como dia/mês/ano ou ano-mês-dia, como 10/12/2026."
        ) from erro


def _tags(valor: object) -> list[str]:
    if valor is None or valor == "":
        return []
    if isinstance(valor, str):
        return [item.strip() for item in valor.split(",") if item.strip()]
    if isinstance(valor, list) and all(isinstance(item, str) for item in valor):
        return [item.strip() for item in valor if item.strip()]
    raise ErroIngestao("Informe as tags como texto.")
