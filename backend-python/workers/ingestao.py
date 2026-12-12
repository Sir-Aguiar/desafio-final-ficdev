import logging

from fila.contrato import Mensagem

logger = logging.getLogger("uvicorn.error")


async def registrar_recebimento(mensagem: Mensagem) -> None:
    # O processamento do documento substitui esta função.
    logger.info(
        "Documento recebido: %s (%s)",
        mensagem.dados.get("documentoId"),
        mensagem.id,
    )
