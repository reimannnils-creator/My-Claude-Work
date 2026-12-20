"""FastAPI Backend for AetherDiff-1: Custom From-Scratch Diffusion Image Model."""

from __future__ import annotations

import base64
import io
import json
import os
import queue
import threading
import time
import uuid
from pathlib import Path
from typing import Dict, List, Optional

import numpy as np
import torch
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from PIL import Image
from pydantic import BaseModel, Field

from .diffusion.dataset import np_to_tensors, render_compositional_scene, tensor_to_png_bytes
from .diffusion.trainer import AetherEngine, to_data_url

ROOT_DIR = Path(__file__).resolve().parent
BASE_CKPT = ROOT_DIR / "checkpoints" / "aetherdiff_base.pt"
RUNTIME_DIR = Path(os.environ.get("AETHERDIFF_RUNTIME_DIR", "/tmp/aetherdiff_runtime"))
RUNTIME_DIR.mkdir(parents=True, exist_ok=True)
GALLERY_FILE = RUNTIME_DIR / "gallery.json"

app = FastAPI(
    title="AetherDiff-1 Diffusion Engine API",
    description="100% From-Scratch PyTorch Conditional Cosine v-Prediction Diffusion & 4x Neural Super-Resolution Model",
    version="1.0.0",
)

allowed_origins = ["http://localhost:3000", "http://127.0.0.1:3000"]
if os.environ.get("BASE44_PREVIEW_MODE") == "1" and os.environ.get("BASE44_PUBLIC_HOST_SUFFIX"):
    allowed_origins.append(f"https://3000-{os.environ['BASE44_PUBLIC_HOST_SUFFIX']}")

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = AetherEngine(base_checkpoint_path=BASE_CKPT, runtime_dir=RUNTIME_DIR)


def _load_gallery() -> List[Dict[str, object]]:
    if not GALLERY_FILE.exists():
        return []
    try:
        return json.loads(GALLERY_FILE.read_text(encoding="utf-8"))
    except Exception:
        return []


def _save_to_gallery(entry: Dict[str, object]) -> None:
    items = _load_gallery()
    items.insert(0, entry)
    items = items[:24]
    GALLERY_FILE.write_text(json.dumps(items), encoding="utf-8")


def _decode_init_image_64(data_url: str) -> torch.Tensor:
    raw_b64 = data_url.split(",", 1)[1] if "," in data_url else data_url
    img_bytes = base64.b64decode(raw_b64)
    pil = Image.open(io.BytesIO(img_bytes)).convert("RGB").resize((64, 64), resample=Image.Resampling.BICUBIC)
    arr = np.asarray(pil, dtype=np.float32) / 127.5 - 1.0
    return torch.from_numpy(arr).permute(2, 0, 1).unsqueeze(0).contiguous()


class GenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=320)
    negative_prompt: str = Field(default="", max_length=240)
    steps: int = Field(default=24, ge=4, le=60)
    guidance_scale: float = Field(default=4.5, ge=1.0, le=10.0)
    sampler: str = Field(default="heun", pattern="^(heun|ddim|ddpm)$")
    seed: Optional[int] = Field(default=None)
    use_super_res: bool = Field(default=True)
    init_image_data_url: Optional[str] = Field(default=None)
    strength: float = Field(default=0.72, ge=0.15, le=0.99)
    save_gallery: bool = Field(default=True)


class TrainStartRequest(BaseModel):
    steps: int = Field(default=100, ge=10, le=1500)
    batch_size: int = Field(default=16, ge=4, le=32)
    lr: float = Field(default=4e-4, ge=2e-5, le=2e-3)


class ForwardNoiseRequest(BaseModel):
    biome_seed: int = Field(default=2026)
    image_data_url: Optional[str] = Field(default=None)


@app.get("/api/health")
def get_health() -> Dict[str, object]:
    st = engine.status()
    return {
        "status": "ok",
        "model": "AetherDiff-1 (Cosine v-Prediction U-Net + 4x DetailRefinerSR)",
        **st,
    }


@app.post("/api/generate")
def generate_image(req: GenerateRequest) -> Dict[str, object]:
    init_64 = None
    if req.init_image_data_url:
        try:
            init_64 = _decode_init_image_64(req.init_image_data_url)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Ungültiges Eingabebild: {exc}") from exc

    result = engine.generate(
        prompt=req.prompt,
        negative_prompt=req.negative_prompt,
        steps=req.steps,
        guidance_scale=req.guidance_scale,
        sampler=req.sampler,
        seed=req.seed,
        use_super_res=req.use_super_res,
        init_image_64=init_64,
        strength=req.strength,
    )
    gen_id = uuid.uuid4().hex[:10]
    result["id"] = gen_id
    result["created_at"] = int(time.time())
    result["mode"] = "img2img" if init_64 is not None else "txt2img"

    if req.save_gallery:
        _save_to_gallery(
            {
                "id": gen_id,
                "prompt": result["prompt"],
                "negative_prompt": result["negative_prompt"],
                "seed": result["seed"],
                "steps": result["steps"],
                "guidance_scale": result["guidance_scale"],
                "sampler": result["sampler"],
                "elapsed_ms": result["elapsed_ms"],
                "mode": result["mode"],
                "image_url": result["image_url"],
                "created_at": result["created_at"],
            }
        )
    return result


@app.post("/api/generate/stream")
def generate_image_stream(req: GenerateRequest):
    """Streams real intermediate reverse-diffusion frames via Server-Sent Events (SSE)."""
    init_64 = None
    if req.init_image_data_url:
        try:
            init_64 = _decode_init_image_64(req.init_image_data_url)
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Ungültiges Eingabebild: {exc}") from exc

    event_q: "queue.Queue[Optional[str]]" = queue.Queue()

    def on_step(step_num: int, total: int, t_val: float, xt_cpu: torch.Tensor, x0_cpu: torch.Tensor) -> None:
        preview_url = to_data_url(tensor_to_png_bytes(xt_cpu if step_num == 0 else x0_cpu, resize_to=256))
        msg = json.dumps(
            {
                "type": "step",
                "step": step_num,
                "total": total,
                "t": round(t_val, 3),
                "preview_url": preview_url,
            }
        )
        event_q.put(f"data: {msg}\n\n")

    def worker() -> None:
        try:
            res = engine.generate(
                prompt=req.prompt,
                negative_prompt=req.negative_prompt,
                steps=req.steps,
                guidance_scale=req.guidance_scale,
                sampler=req.sampler,
                seed=req.seed,
                use_super_res=req.use_super_res,
                init_image_64=init_64,
                strength=req.strength,
                step_callback=on_step,
            )
            gen_id = uuid.uuid4().hex[:10]
            res["id"] = gen_id
            res["created_at"] = int(time.time())
            res["mode"] = "img2img" if init_64 is not None else "txt2img"
            if req.save_gallery:
                _save_to_gallery(
                    {
                        "id": gen_id,
                        "prompt": res["prompt"],
                        "negative_prompt": res["negative_prompt"],
                        "seed": res["seed"],
                        "steps": res["steps"],
                        "guidance_scale": res["guidance_scale"],
                        "sampler": res["sampler"],
                        "elapsed_ms": res["elapsed_ms"],
                        "mode": res["mode"],
                        "image_url": res["image_url"],
                        "created_at": res["created_at"],
                    }
                )
            done_msg = json.dumps({"type": "complete", "result": res})
            event_q.put(f"data: {done_msg}\n\n")
        except Exception as exc:
            err_msg = json.dumps({"type": "error", "message": str(exc)})
            event_q.put(f"data: {err_msg}\n\n")
        finally:
            event_q.put(None)

    threading.Thread(target=worker, daemon=True).start()

    def stream_gen():
        while True:
            chunk = event_q.get()
            if chunk is None:
                break
            yield chunk

    return StreamingResponse(
        stream_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@app.post("/api/forward-noise")
def preview_forward_diffusion(req: ForwardNoiseRequest) -> Dict[str, object]:
    """Demonstrates exact forward Gaussian diffusion q(x_t | x_0) = alpha_t * x_0 + sigma_t * eps."""
    if req.image_data_url:
        x0 = _decode_init_image_64(req.image_data_url)[0]
        caption = "Benutzerbild"
    else:
        scene = render_compositional_scene(req.biome_seed)
        x0, _ = np_to_tensors(scene.img_256)
        caption = scene.caption_de

    gen = torch.Generator(device="cpu").manual_seed(12345)
    eps = torch.randn(x0.shape, dtype=x0.dtype, generator=gen)
    steps_out = []
    for t_val in [0.0, 0.2, 0.4, 0.6, 0.8, 1.0]:
        t_tensor = torch.tensor([t_val], dtype=torch.float32)
        xt, _, phi, _ = engine.scheduler.q_sample(x0.unsqueeze(0), t_tensor, noise=eps.unsqueeze(0))
        a = float(torch.cos(phi[0]).item())
        s = float(torch.sin(phi[0]).item())
        steps_out.append(
            {
                "t": t_val,
                "alpha": round(a, 4),
                "sigma": round(s, 4),
                "image_url": to_data_url(tensor_to_png_bytes(xt[0], resize_to=192)),
            }
        )
    return {"caption": caption, "frames": steps_out}


@app.get("/api/model/architecture")
def get_model_architecture() -> Dict[str, object]:
    with engine._lock:
        shadow = engine.ema.shadow
        layers = shadow.inspect_layers()
        breakdown = shadow.parameter_breakdown()
    return {
        "name": "AetherDiff-1",
        "formulation": "Variance-Preserving Trigonometric Cosine Diffusion (v-Prediction) + Classifier-Free Guidance",
        "base_resolution": "64x64x3 RGB Tensor (12,288 continuous dimensions)",
        "upscaled_resolution": "256x256x3 RGB Tensor via DetailRefinerSR (196,608 values)",
        "vocab_size": engine.tokenizer.vocab_size,
        "max_seq_len": engine.tokenizer.max_seq_len,
        "parameters": breakdown,
        "layers": layers,
        "schedule_curve": engine.scheduler.schedule_curve(25),
        "total_steps_trained": engine.total_steps_trained,
        "checkpoint_source": engine.checkpoint_source,
    }


@app.get("/api/train/status")
def get_train_status() -> Dict[str, object]:
    return engine.status()


@app.post("/api/train/start")
def start_training(req: TrainStartRequest) -> Dict[str, object]:
    return engine.start_background_training(steps=req.steps, batch_size=req.batch_size, lr=req.lr)


@app.post("/api/train/stop")
def stop_training() -> Dict[str, object]:
    return engine.stop_training()


@app.post("/api/train/reset-to-base")
def reset_training() -> Dict[str, object]:
    return engine.reset_to_base()


@app.get("/api/train/dataset-preview")
def get_dataset_preview() -> Dict[str, object]:
    return {"samples": engine.dataset_samples_preview(8)}


@app.post("/api/train/custom-sample")
async def upload_custom_training_sample(
    caption: str = Form(...),
    file: UploadFile = File(...),
) -> Dict[str, object]:
    if not caption.strip():
        raise HTTPException(status_code=400, detail="Bitte eine Bildbeschreibung (Prompt) angeben.")
    raw = await file.read()
    try:
        pil = Image.open(io.BytesIO(raw)).convert("RGB")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Bild konnte nicht gelesen werden: {exc}") from exc

    info = engine.add_custom_training_image(pil, caption)
    return {"status": "added", **info}


@app.get("/api/gallery")
def list_gallery() -> Dict[str, object]:
    return {"items": _load_gallery()}


@app.delete("/api/gallery/{item_id}")
def delete_gallery_item(item_id: str) -> Dict[str, object]:
    items = [it for it in _load_gallery() if it.get("id") != item_id]
    GALLERY_FILE.write_text(json.dumps(items), encoding="utf-8")
    return {"items": items}
