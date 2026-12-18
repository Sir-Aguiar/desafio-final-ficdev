FROM python:3.14.11-slim-bookworm

WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 WHISPER_DIR=/opt/whisper

# Leitura de anexos toda local: OCR (Tesseract), PDF (poppler) e vídeo (ffmpeg).
RUN apt-get update \
    && apt-get install -y --no-install-recommends tesseract-ocr tesseract-ocr-por ffmpeg poppler-utils \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt \
    && useradd --uid 10001 --create-home python-app

# Modelo Whisper escolhido na construção (padrão `base`, cabe na VPS de 4 GB). Ele entra na imagem: em execução nenhuma mídia sai da VPS.
ARG WHISPER_MODELO=base
ENV WHISPER_MODELO=$WHISPER_MODELO
RUN python -c "import os; from faster_whisper import WhisperModel; WhisperModel(os.environ['WHISPER_MODELO'], device='cpu', compute_type='int8', download_root='/opt/whisper')" \
    && chmod -R a+rX /opt/whisper

COPY app.py audio.py minuta.py gerencial.py ./
COPY assets ./assets
COPY ingestao ./ingestao
COPY midia ./midia
USER python-app
EXPOSE 8000

CMD ["python", "-m", "uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
