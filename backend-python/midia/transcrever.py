"""`python -m midia.transcrever <arquivo>`: imprime {"texto": ...}. O texto só vai para a saída padrão."""
import json
import os
import sys


def main() -> None:
    from faster_whisper import WhisperModel

    modelo = WhisperModel(
        os.environ.get("WHISPER_MODELO", "small"),
        device="cpu",
        compute_type="int8",
        cpu_threads=2,
        download_root=os.environ.get("WHISPER_DIR", "/opt/whisper"),
        local_files_only=True,
    )
    segmentos, _ = modelo.transcribe(sys.argv[1], language="pt", vad_filter=True, beam_size=1)
    texto = " ".join(segmento.text.strip() for segmento in segmentos)
    print(json.dumps({"texto": texto}, ensure_ascii=False))


if __name__ == "__main__":
    main()
