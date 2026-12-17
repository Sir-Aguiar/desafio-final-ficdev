"""Situação da indexação. A gravação dos trechos continua na mesma transação."""

import psycopg

from ingestao.erros import ErroIngestao
from ingestao.persistir import conectar

ENCERRADAS = ("INDEXADO", "FALHOU")


def codigo_de(motivo: str) -> str:
    if motivo == "Arquivo não encontrado.":
        return "ARQUIVO_AUSENTE"
    if motivo == "O arquivo não tem texto para indexar.":
        return "SEM_TEXTO"
    if motivo == "O PDF está protegido por senha.":
        return "PDF_PROTEGIDO"
    if motivo.startswith("Não foi possível ler o texto"):
        return "TEXTO_ILEGIVEL"
    if motivo == "Não foi possível gerar os embeddings.":
        return "EMBEDDING"
    if motivo == "Não foi possível gravar os trechos.":
        return "GRAVACAO"
    if motivo == "A indexação excedeu as tentativas.":
        return "LIMITE_TENTATIVAS"
    if motivo == "A mensagem não é um objeto JSON.":
        return "MENSAGEM_INVALIDA"
    if motivo == "A indexação não foi enfileirada.":
        return "FILA_INDISPONIVEL"
    return "FALHA_INDEXACAO"


def preparar_job(conexao, job_id: str) -> str | None:
    """Marca a tentativa como em processamento. Devolve a situação atual."""
    try:
        atual = conexao.execute(
            'SELECT situacao FROM operacao."JobIngestao" WHERE id = %s::uuid',
            (job_id,),
        ).fetchone()
        if atual is None:
            return None
        situacao = atual[0]
        if situacao in ENCERRADAS:
            return situacao
        conexao.execute(
            """
            UPDATE operacao."JobIngestao"
            SET situacao = 'PROCESSANDO',
                "iniciadoEm" = COALESCE("iniciadoEm", now())
            WHERE id = %s::uuid
              AND situacao IN ('ENFILEIRADO', 'PROCESSANDO')
            """,
            (job_id,),
        )
    except psycopg.Error as erro:
        raise ErroIngestao("Não foi possível gravar os trechos.") from erro
    return "PROCESSANDO"


def registrar_falha(job_id: str, motivo: str) -> None:
    """Não apaga trechos. Uma falha deixa o índice anterior no lugar."""
    try:
        with conectar() as conexao:
            conexao.execute(
                """
                UPDATE operacao."JobIngestao"
                SET situacao = 'FALHOU',
                    "codigoErro" = %s,
                    motivo = %s,
                    "concluidoEm" = now()
                WHERE id = %s::uuid
                  AND situacao <> 'INDEXADO'
                """,
                (codigo_de(motivo), motivo[:500], job_id),
            )
    except (ErroIngestao, psycopg.Error, OSError):
        return
