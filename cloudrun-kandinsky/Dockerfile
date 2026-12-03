FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    HF_HUB_DISABLE_TELEMETRY=1 \
    HF_HOME=/models/hf-cache \
    ISR_MODEL_PATH=/models/kandinsky-imagesr \
    PORT=8080

WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY LICENSE /app/LICENSE
COPY kandinsky_image_sr /app/kandinsky_image_sr
COPY server.py /app/server.py

# Optional: bake model weights at build time for faster cold starts if PREFETCH_MODEL=1
ARG PREFETCH_MODEL=0
RUN if [ "$PREFETCH_MODEL" = "1" ]; then \
      python -c "from huggingface_hub import snapshot_download; snapshot_download('kandinskylab/Kandinsky-ImageSR-2.0', revision='44f95143faaac940723baba66e82ad01e8f0cba7', local_dir='/models/kandinsky-imagesr', allow_patterns=['model_index.json','transformer/*.json','transformer/*.safetensors','vae/*'], token=False)"; \
    fi

EXPOSE 8080
CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "8080", "--workers", "1"]
