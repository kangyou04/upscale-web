"""Modal Serverless NVIDIA L4 GPU backend for AI 2.0 (Kandinsky ImageSR 2.0).

Same HTTP contract as Cloud Run (`POST /v1/enhance` + Bearer token),
so switching to Google Cloud Run later only changes one URL.
"""

import hmac
import io
import os
import time
from pathlib import Path
from tempfile import NamedTemporaryFile

import modal

APP_NAME = "upscale-ai20-gpu"
MODEL_ID = "kandinskylab/Kandinsky-ImageSR-2.0"
MODEL_REVISION = "44f95143faaac940723baba66e82ad01e8f0cba7"
CACHE_DIR = "/models/hf-cache"
MAX_OUTPUT_SIDE = 8192
MAX_UPLOAD_BYTES = 20 * 1024 * 1024

app = modal.App(APP_NAME)
model_volume = modal.Volume.from_name("upscale-ai20-model-cache", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "accelerate>=1.7,<2",
        "diffusers==0.41.0",
        "fastapi>=0.115,<1",
        "huggingface-hub>=1.32,<2",
        "Pillow>=10",
        "python-multipart>=0.0.20",
        "safetensors>=0.8,<0.9",
        "torch>=2.10,<2.14",
        "transformers>=5.20,<6",
    )
    .add_local_dir(
        str(Path(__file__).resolve().parents[1] / "cloudrun-kandinsky" / "kandinsky_image_sr"),
        remote_path="/app/kandinsky_image_sr",
    )
)


def _fit_input_size(size: tuple[int, int], scale: int) -> tuple[int, int]:
    max_input_side = MAX_OUTPUT_SIDE // scale
    longest = max(size)
    if longest <= max_input_side:
        return size
    width, height = size
    ratio = max_input_side / longest
    return max(1, round(width * ratio)), max(1, round(height * ratio))


@app.cls(
    image=image,
    gpu="L4",
    max_containers=1,
    scaledown_window=60,
    timeout=300,
    volumes={CACHE_DIR: model_volume},
    secrets=[modal.Secret.from_name("upscale-ai20-secret")],
)
class UpscalerService:
    @modal.enter()
    def load_model(self) -> None:
        import sys

        if "/app" not in sys.path:
            sys.path.insert(0, "/app")

        import torch
        from huggingface_hub import snapshot_download
        from kandinsky_image_sr import KandinskyImageSRPipeline

        os.environ["HF_HOME"] = CACHE_DIR
        os.environ["HF_HUB_DISABLE_TELEMETRY"] = "1"

        model_dir = snapshot_download(
            MODEL_ID,
            revision=MODEL_REVISION,
            cache_dir=CACHE_DIR,
            allow_patterns=["model_index.json", "transformer/*.json", "transformer/*.safetensors", "vae/*"],
            token=False,
        )
        model_volume.commit()
        self.pipeline = KandinskyImageSRPipeline.from_pretrained(
            model_dir,
            dtype=torch.bfloat16,
            local_files_only=True,
        ).to("cuda")

    @modal.asgi_app()
    def web(self):
        import torch
        from fastapi import FastAPI, HTTPException, Request
        from fastapi.responses import JSONResponse, Response
        from kandinsky_image_sr.image_processor import to_srgb
        from kandinsky_image_sr.png import save_png
        from PIL import Image

        api = FastAPI(title="AI 2.0 Upscaler API", docs_url=None, redoc_url=None)
        expected_key = os.getenv("KANDINSKY_API_KEY", "").strip()

        @api.get("/healthz")
        async def healthz():
            return JSONResponse({"ok": True, "gpu": "L4", "backend": "modal"})

        @api.post("/v1/enhance")
        async def enhance(request: Request):
            authorization = request.headers.get("authorization")
            if expected_key:
                if not authorization or not authorization.startswith("Bearer "):
                    raise HTTPException(status_code=401, detail="Unauthorized")
                provided = authorization.removeprefix("Bearer ").strip()
                if not hmac.compare_digest(provided, expected_key):
                    raise HTTPException(status_code=403, detail="Forbidden")

            form = await request.form()
            file = form.get("file")
            if file is None or not hasattr(file, "read"):
                raise HTTPException(status_code=400, detail="Missing file")

            try:
                scale = int(form.get("scale", 4))
                creativity = int(form.get("creativity", 4))
            except (TypeError, ValueError) as exc:
                raise HTTPException(status_code=400, detail="Invalid scale or creativity") from exc

            if scale not in (1, 2, 4):
                raise HTTPException(status_code=400, detail="scale must be 1, 2, or 4")
            if not 0 <= creativity <= 8:
                raise HTTPException(status_code=400, detail="creativity must be 0..8")

            raw_bytes = await file.read()
            if not raw_bytes:
                raise HTTPException(status_code=400, detail="Empty file")
            if len(raw_bytes) > MAX_UPLOAD_BYTES:
                raise HTTPException(status_code=413, detail="File too large")

            started = time.perf_counter()
            with Image.open(io.BytesIO(raw_bytes)) as opened:
                img = to_srgb(opened)
            fitted = _fit_input_size(img.size, scale)
            if fitted != img.size:
                img = img.resize(fitted, resample=Image.Resampling.LANCZOS)

            with torch.inference_mode():
                result = self.pipeline(img, upscale_factor=scale, creativity=creativity).images[0]

            with NamedTemporaryFile(suffix=".png", delete=False) as tmp:
                tmp_path = Path(tmp.name)
            try:
                save_png(result, tmp_path)
                png_bytes = tmp_path.read_bytes()
            finally:
                tmp_path.unlink(missing_ok=True)

            elapsed_ms = int((time.perf_counter() - started) * 1000)
            return Response(
                content=png_bytes,
                media_type="image/png",
                headers={
                    "X-Input-Size": f"{fitted[0]}x{fitted[1]}",
                    "X-Output-Size": f"{result.size[0]}x{result.size[1]}",
                    "X-Elapsed-Ms": str(elapsed_ms),
                    "Cache-Control": "no-store",
                },
            )

        return api
