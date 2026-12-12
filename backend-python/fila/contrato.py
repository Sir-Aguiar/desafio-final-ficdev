from dataclasses import dataclass

# Mesmos nomes do FilaService do Nest.
FILA_INGESTAO = "ingestao:documentos"
FILA_FALHAS = "ingestao:falhas"
GRUPO = "workers"
CAMPO_DADOS = "dados"
CAMPO_ID_ORIGEM = "idOrigem"
CONSUMIDOR_INGESTAO = "python-ingestao"
MAX_ENTREGAS = 5
OCIOSO_MS = 10 * 60 * 1000
LOTE = 10
BLOQUEIO_MS = 5000


@dataclass(frozen=True)
class Mensagem:
    id: str
    dados: dict[str, object]
    id_origem: str | None
