import argparse
import json
import sys
from pathlib import Path

from ingestao.erros import ErroIngestao
from ingestao.servico import ingerir


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Extrai um arquivo, gera embeddings e grava os trechos no pgvector."
    )
    parser.add_argument("--arquivo", required=True, help="PDF, DOCX, CSV, XLSX, TXT ou Markdown.")
    parser.add_argument(
        "--metadados",
        required=True,
        help="JSON com os metadados enviados junto do arquivo.",
    )
    args = parser.parse_args()

    try:
        bruto = json.loads(Path(args.metadados).read_text(encoding="utf-8-sig"))
        resultado = ingerir(Path(args.arquivo), bruto)
    except ErroIngestao as erro:
        print(str(erro), file=sys.stderr)
        raise SystemExit(1) from erro
    except (OSError, json.JSONDecodeError) as erro:
        print("Não foi possível ler os metadados.", file=sys.stderr)
        raise SystemExit(1) from erro

    print(json.dumps(resultado, ensure_ascii=False))


if __name__ == "__main__":
    main()
