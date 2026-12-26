"""Cloud Run GPU (NVIDIA L4) inference API for:
1. AI 2.0 Super Resolution (Kandinsky ImageSR 2.0, MIT) -> POST /v1/enhance
2. AI 2.0 Background Removal (BiRefNet, MIT)            -> POST /v1/remove-bg
"""

import asyncio
import hmac
import io
import json
import os
import time
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Optional, Tuple

import torch
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, Response
from huggingface_hub import snapshot_download
from PIL import Image
from torchvision import transforms

from kandinsky_image_sr import KandinskyImageSRPipeline
from kandinsky_image_sr.image_processor import to_srgb
from kandinsky_image_sr.pipeline import DEFAULT_TIMESTEPS
from kandinsky_image_sr.png import save_png

MODEL_ID = "kandinskylab/Kandinsky-ImageSR-2.0"
DEFAULT_MODEL_REVISION = "44f95143faaac940723baba66e82ad01e8f0cba7"
DEFAULT_MODEL_PATH = "/models/kandinsky-imagesr"
BIREFNET_MODEL_ID = "ZhengPeng7/BiRefNet"
BIREFNET_REVISION = os.getenv("ISR_BIREFNET_REVISION", "ee8863f3d5a45cee9a24359528309b5b8b8ced06")
MAX_OUTPUT_SIDE = int(os.getenv("ISR_MAX_OUTPUT_SIDE", "4096"))
MAX_RMBG_SIDE = int(os.getenv("ISR_MAX_RMBG_SIDE", "4096"))
MAX_UPLOAD_BYTES = int(os.getenv("ISR_MAX_UPLOAD_BYTES", str(20 * 1024 * 1024)))
MAX_IMAGE_PIXELS = int(os.getenv("ISR_MAX_IMAGE_PIXELS", str(36_000_000)))
API_KEY = os.getenv("KANDINSKY_API_KEY", "").strip()

Image.MAX_IMAGE_PIXELS = MAX_IMAGE_PIXELS

app = FastAPI(title="AI 2.0 Studio Cloud Run GPU API", docs_url=None, redoc_url=None)
_pipeline: Optional[KandinskyImageSRPipeline] = None
_birefnet = None
_load_lock = asyncio.Lock()
_birefnet_lock = asyncio.Lock()
_infer_semaphore = asyncio.Semaphore(1)

_rmbg_transform = transforms.Compose(
    [
        transforms.Resize((1024, 1024)),
        transforms.ToTensor(),
        transforms.Normalize([0.485, 0.456, 0.406], [0.229, 0.224, 0.225]),
    ]
)


def _resolve_device() -> str:
    if os.getenv("ISR_DEVICE"):
        return os.environ["ISR_DEVICE"]
    return "cuda" if torch.cuda.is_available() else "cpu"


def _resolve_model_path() -> Path:
    mounted = Path(os.getenv("ISR_MODEL_PATH", DEFAULT_MODEL_PATH))
    transformer = mounted / "transformer/config.json"
    index = mounted / "model_index.json"
    if transformer.is_file() and index.is_file():
        config = json.loads(index.read_text(encoding="utf-8"))
        if (
            json.loads(transformer.read_text(encoding="utf-8")).get("baked_visual_modulation")
            and 1 in config.get("upscale_factors", ())
            and config.get("one_step_t_by_factor", {}).get("1") == DEFAULT_TIMESTEPS[1]
        ):
            return mounted
    return Path(
        snapshot_download(
            MODEL_ID,
            revision=os.getenv("ISR_MODEL_REVISION", DEFAULT_MODEL_REVISION),
            allow_patterns=["model_index.json", "transformer/*.json", "transformer/*.safetensors", "vae/*"],
            token=False,
        )
    )


def _load_pipeline_sync() -> KandinskyImageSRPipeline:
    device = _resolve_device()
    dtype = torch.bfloat16 if device == "cuda" else torch.float32
    return KandinskyImageSRPipeline.from_pretrained(
        _resolve_model_path(),
        dtype=dtype,
        local_files_only=True,
    ).to(device)


async def _get_pipeline() -> KandinskyImageSRPipeline:
    global _pipeline
    if _pipeline is not None:
        return _pipeline
    async with _load_lock:
        if _pipeline is None:
            _pipeline = await asyncio.to_thread(_load_pipeline_sync)
    return _pipeline


def _load_birefnet_sync():
    from transformers import AutoModelForImageSegmentation

    device = _resolve_device()
    dtype = torch.float16 if device == "cuda" else torch.float32
    model = AutoModelForImageSegmentation.from_pretrained(
        BIREFNET_MODEL_ID,
        revision=BIREFNET_REVISION,
        trust_remote_code=True,
    )
    model.to(device=device, dtype=dtype)
    model.eval()
    return model


async def _get_birefnet():
    global _birefnet
    if _birefnet is not None:
        return _birefnet
    async with _birefnet_lock:
        if _birefnet is None:
            _birefnet = await asyncio.to_thread(_load_birefnet_sync)
    return _birefnet


def _fit_input_size(size: Tuple[int, int], scale: int) -> Tuple[int, int]:
    max_input_side = MAX_OUTPUT_SIDE // scale
    longest = max(size)
    if longest <= max_input_side:
        return size
    width, height = size
    ratio = max_input_side / longest
    return max(1, round(width * ratio)), max(1, round(height * ratio))


def _fit_max_side(size: Tuple[int, int], max_side: int) -> Tuple[int, int]:
    longest = max(size)
    if longest <= max_side:
        return size
    width, height = size
    ratio = max_side / longest
    return max(1, round(width * ratio)), max(1, round(height * ratio))


def _verify_auth(request: Request) -> None:
    if not API_KEY:
        raise HTTPException(status_code=503, detail="Server authentication key not configured")
    authorization = request.headers.get("authorization")
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    provided = authorization.removeprefix("Bearer ").strip()
    if not hmac.compare_digest(provided, API_KEY):
        raise HTTPException(status_code=403, detail="Forbidden")


def _run_inference_sync(
    pipeline: KandinskyImageSRPipeline, raw_bytes: bytes, scale: int, creativity: int
) -> Tuple[bytes, Tuple[int, int], Tuple[int, int]]:
    with Image.open(io.BytesIO(raw_bytes)) as opened:
        image = to_srgb(opened)
    original_size = image.size
    fitted_size = _fit_input_size(original_size, scale)
    if fitted_size != original_size:
        image = image.resize(fitted_size, resample=Image.Resampling.LANCZOS)

    with torch.inference_mode():
        result = pipeline(image, upscale_factor=scale, creativity=creativity).images[0]

    with NamedTemporaryFile(suffix=".png", delete=False) as tmp:
        tmp_path = Path(tmp.name)
    try:
        save_png(result, tmp_path)
        png_bytes = tmp_path.read_bytes()
    finally:
        tmp_path.unlink(missing_ok=True)

    return png_bytes, fitted_size, result.size


def _run_remove_bg_sync(birefnet, raw_bytes: bytes) -> Tuple[bytes, Tuple[int, int], Tuple[int, int]]:
    with Image.open(io.BytesIO(raw_bytes)) as opened:
        img = to_srgb(opened)
    fitted = _fit_max_side(img.size, MAX_RMBG_SIDE)
    if fitted != img.size:
        img = img.resize(fitted, resample=Image.Resampling.LANCZOS)

    device = _resolve_device()
    dtype = torch.float16 if device == "cuda" else torch.float32
    input_tensor = _rmbg_transform(img).unsqueeze(0).to(device=device, dtype=dtype)

    with torch.inference_mode():
        preds = birefnet(input_tensor)[-1].sigmoid().cpu()

    pred = preds[0].squeeze().float().clamp(0.0, 1.0)
    mask = transforms.ToPILImage()(pred).resize(img.size, resample=Image.Resampling.LANCZOS)
    rgba = img.convert("RGBA")
    rgba.putalpha(mask)

    buf = io.BytesIO()
    rgba.save(buf, format="PNG", optimize=True)
    return buf.getvalue(), fitted, rgba.size


@app.get("/healthz")
async def healthz() -> JSONResponse:
    return JSONResponse(
        {
            "ok": True,
            "gpu": "L4",
            "backend": "cloudrun-asia-southeast1",
            "features": ["enhance", "remove-bg"],
            "model_loaded": _pipeline is not None,
            "cuda_available": torch.cuda.is_available(),
        }
    )


@app.post("/v1/enhance")
async def enhance(request: Request) -> Response:
    _verify_auth(request)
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
        raise HTTPException(status_code=400, detail="creativity must be between 0 and 8")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds size limit")

    started = time.perf_counter()
    pipeline = await _get_pipeline()

    async with _infer_semaphore:
        try:
            png_bytes, input_size, output_size = await asyncio.to_thread(
                _run_inference_sync, pipeline, raw_bytes, scale, creativity
            )
        except Image.DecompressionBombError as exc:
            raise HTTPException(status_code=413, detail="Image dimensions exceed safety limit") from exc
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Image processing failed: {exc}") from exc

    elapsed_ms = int((time.perf_counter() - started) * 1000)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={
            "X-Input-Size": f"{input_size[0]}x{input_size[1]}",
            "X-Output-Size": f"{output_size[0]}x{output_size[1]}",
            "X-Elapsed-Ms": str(elapsed_ms),
            "Cache-Control": "no-store",
        },
    )


@app.post("/v1/remove-bg")
async def remove_bg(request: Request) -> Response:
    _verify_auth(request)
    form = await request.form()
    file = form.get("file")
    if file is None or not hasattr(file, "read"):
        raise HTTPException(status_code=400, detail="Missing file")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Empty file")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds size limit")

    started = time.perf_counter()
    birefnet = await _get_birefnet()

    async with _infer_semaphore:
        try:
            png_bytes, input_size, output_size = await asyncio.to_thread(
                _run_remove_bg_sync, birefnet, raw_bytes
            )
        except Image.DecompressionBombError as exc:
            raise HTTPException(status_code=413, detail="Image dimensions exceed safety limit") from exc
        except Exception as exc:
            raise HTTPException(status_code=422, detail=f"Background removal failed: {exc}") from exc

    elapsed_ms = int((time.perf_counter() - started) * 1000)
    return Response(
        content=png_bytes,
        media_type="image/png",
        headers={
            "X-Input-Size": f"{input_size[0]}x{input_size[1]}",
            "X-Output-Size": f"{output_size[0]}x{output_size[1]}",
            "X-Elapsed-Ms": str(elapsed_ms),
            "Cache-Control": "no-store",
        },
    )
