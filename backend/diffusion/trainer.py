"""End-to-End PyTorch Diffusion & Super-Resolution Training Engine.

Trains `AetherDiffSystem` from pure random initialization using:
  - AdamW optimizer + Cosine learning-rate schedule with warmup
  - Stratified continuous-time v-prediction MSE + SNR-weighted L1 & spatial edge loss
  - Classifier-Free Guidance (CFG) conditioning dropout (p = 0.15)
  - Joint/alternating 4x Neural Super-Resolution training (`DetailRefinerSR`)
  - Exponential Moving Average (`EMA`) shadow weights for thread-safe live inference
"""

from __future__ import annotations

import base64
import os
import threading
import time
from pathlib import Path
from typing import Dict, List, Optional

import torch
from PIL import Image
from torch.utils.data import DataLoader

from .architecture import AetherDiffSystem, EMA
from .dataset import CompositionalDiffusionDataset, render_compositional_scene, tensor_to_png_bytes, np_to_tensors
from .scheduler import CosineDiffusionScheduler
from .tokenizer import AetherTokenizer


def to_data_url(png_bytes: bytes) -> str:
    return "data:image/png;base64," + base64.b64encode(png_bytes).decode("ascii")


class AetherEngine:
    """Manages model weights, EMA inference, live background training, and checkpoints."""

    def __init__(
        self,
        base_checkpoint_path: Path,
        runtime_dir: Path,
        device: Optional[str] = None,
    ):
        self.base_checkpoint_path = base_checkpoint_path
        self.runtime_dir = runtime_dir
        self.runtime_dir.mkdir(parents=True, exist_ok=True)
        self.runtime_checkpoint_path = self.runtime_dir / "aetherdiff_live.pt"

        if device:
            self.device = torch.device(device)
        elif torch.cuda.is_available():
            self.device = torch.device("cuda")
        else:
            self.device = torch.device("cpu")
            torch.set_num_threads(max(1, min(4, os.cpu_count() or 4)))

        self.tokenizer = AetherTokenizer()
        self.scheduler = CosineDiffusionScheduler(self.tokenizer)

        self.model = AetherDiffSystem().to(self.device)
        self.ema = EMA(self.model, decay=0.992)

        self.total_steps_trained: int = 0
        self.total_samples_seen: int = 0
        self.loss_history: List[Dict[str, float]] = []
        self.latest_val_preview: Optional[Dict[str, object]] = None
        self.checkpoint_source: str = "random_init"

        self._lock = threading.Lock()
        self._train_thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self.is_training: bool = False
        self.target_steps: int = 0
        self.run_steps_done: int = 0
        self.dataset: Optional[CompositionalDiffusionDataset] = None

        self._try_load_initial_weights()

    def _try_load_initial_weights(self) -> None:
        for candidate, label in [
            (self.runtime_checkpoint_path, "live_finetuned"),
            (self.base_checkpoint_path, "base_pretrained"),
        ]:
            if candidate.exists():
                try:
                    self.load_checkpoint(candidate, source_label=label)
                    return
                except Exception as exc:
                    print(f"[AetherDiff] Failed loading {candidate}: {exc}")

    def save_checkpoint(self, path: Path) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        # Store weights in float16 for compact ~6 MB storage while preserving accuracy
        ema_fp16 = {k: v.detach().cpu().half() for k, v in self.ema.shadow.state_dict().items()}
        payload = {
            "format": "aetherdiff_v1",
            "steps": self.total_steps_trained,
            "samples_seen": self.total_samples_seen,
            "ema_state_fp16": ema_fp16,
            "loss_history": self.loss_history[-120:],
        }
        tmp = path.with_suffix(".tmp")
        torch.save(payload, tmp)
        tmp.replace(path)

    def load_checkpoint(self, path: Path, source_label: str = "checkpoint") -> None:
        payload = torch.load(path, map_location="cpu", weights_only=False)
        state_fp32 = {k: v.float() for k, v in payload["ema_state_fp16"].items()}
        with self._lock:
            self.model.load_state_dict(state_fp32, strict=True)
            self.ema.shadow.load_state_dict(state_fp32, strict=True)
            self.model.to(self.device)
            self.ema.shadow.to(self.device).eval()
            self.total_steps_trained = int(payload.get("steps", 0))
            self.ema.updates = self.total_steps_trained
            self.total_samples_seen = int(payload.get("samples_seen", 0))
            self.loss_history = list(payload.get("loss_history", []))
            self.checkpoint_source = source_label

    def reset_to_base(self) -> Dict[str, object]:
        if self.is_training:
            self.stop_training()
        if self.runtime_checkpoint_path.exists():
            self.runtime_checkpoint_path.unlink()
        if self.base_checkpoint_path.exists():
            self.load_checkpoint(self.base_checkpoint_path, source_label="base_pretrained")
        else:
            with self._lock:
                self.model = AetherDiffSystem().to(self.device)
                self.ema = EMA(self.model, decay=0.992)
                self.total_steps_trained = 0
                self.total_samples_seen = 0
                self.loss_history = []
                self.checkpoint_source = "random_init"
        return self.status()

    def ensure_dataset(self, num_base_samples: int = 560) -> CompositionalDiffusionDataset:
        if self.dataset is None:
            self.dataset = CompositionalDiffusionDataset(num_base_samples=num_base_samples)
        return self.dataset

    def generate(
        self,
        prompt: str,
        negative_prompt: str = "",
        steps: int = 24,
        guidance_scale: float = 4.5,
        sampler: str = "heun",
        seed: Optional[int] = None,
        use_super_res: bool = True,
        init_image_64: Optional[torch.Tensor] = None,
        strength: float = 0.75,
        step_callback=None,
    ) -> Dict[str, object]:
        # Snapshot EMA shadow reference safely for lock-free forward denoising
        with self._lock:
            infer_system = self.ema.shadow

        raw = self.scheduler.sample(
            system=infer_system,
            prompt=prompt,
            negative_prompt=negative_prompt,
            steps=steps,
            guidance_scale=guidance_scale,
            sampler=sampler,
            seed=seed,
            use_super_res=use_super_res,
            init_image_64=init_image_64,
            strength=strength,
            step_callback=step_callback,
        )

        frames_out = []
        for item in raw["trajectory"]:
            frames_out.append(
                {
                    "step": item["step"],
                    "t": item["t"],
                    "snr_db": item["snr_db"],
                    "xt_url": to_data_url(tensor_to_png_bytes(item["xt"], resize_to=128)),
                    "x0_url": to_data_url(tensor_to_png_bytes(item["x0_pred"], resize_to=128)),
                }
            )

        return {
            "prompt": prompt,
            "negative_prompt": negative_prompt,
            "seed": raw["seed"],
            "steps": raw["steps"],
            "guidance_scale": raw["guidance_scale"],
            "sampler": raw["sampler"],
            "elapsed_ms": raw["elapsed_ms"],
            "matched_concepts": raw["matched_concepts"],
            "image_url": to_data_url(tensor_to_png_bytes(raw["image_256"])),
            "image_64_url": to_data_url(tensor_to_png_bytes(raw["image_64"], resize_to=256)),
            "trajectory": frames_out,
            "attention_maps": raw["attention_maps"],
            "model_steps_trained": self.total_steps_trained,
        }

    def start_background_training(
        self,
        steps: int = 120,
        batch_size: int = 16,
        lr: float = 4e-4,
    ) -> Dict[str, object]:
        if self.is_training:
            return self.status()

        steps = max(10, min(int(steps), 2000))
        batch_size = max(4, min(int(batch_size), 32))
        lr = max(2e-5, min(float(lr), 2e-3))

        self._stop_event.clear()
        self.is_training = True
        self.target_steps = steps
        self.run_steps_done = 0

        self._train_thread = threading.Thread(
            target=self._run_training_loop,
            args=(steps, batch_size, lr, self.runtime_checkpoint_path, False),
            daemon=True,
        )
        self._train_thread.start()
        return self.status()

    def stop_training(self) -> Dict[str, object]:
        self._stop_event.set()
        if self._train_thread and self._train_thread.is_alive():
            self._train_thread.join(timeout=5.0)
        self.is_training = False
        return self.status()

    def train_blocking(
        self,
        steps: int,
        batch_size: int,
        lr: float,
        save_path: Path,
        num_dataset_samples: int = 700,
        ema_decay: float = 0.988,
    ) -> None:
        self.ema.decay = ema_decay
        self.dataset = CompositionalDiffusionDataset(num_base_samples=num_dataset_samples)
        self._stop_event.clear()
        self.is_training = True
        self.target_steps = steps
        self.run_steps_done = 0
        self._run_training_loop(steps, batch_size, lr, save_path, verbose=True)

    def _run_training_loop(
        self,
        steps: int,
        batch_size: int,
        lr: float,
        save_path: Path,
        verbose: bool = False,
    ) -> None:
        try:
            ds = self.ensure_dataset()
            loader = DataLoader(ds, batch_size=batch_size, shuffle=True, drop_last=True)

            diff_params = list(self.model.text_encoder.parameters()) + list(self.model.unet.parameters())
            sr_params = list(self.model.sr_net.parameters())

            opt_diff = torch.optim.AdamW(diff_params, lr=lr, weight_decay=1e-4, betas=(0.9, 0.99))
            opt_sr = torch.optim.AdamW(sr_params, lr=lr * 1.2, weight_decay=1e-5)

            warmup_steps = min(15, max(1, steps // 10))

            def _lr_lambda(step_idx: int) -> float:
                if step_idx < warmup_steps:
                    return float(step_idx + 1) / float(warmup_steps)
                progress = float(step_idx - warmup_steps) / float(max(1, steps - warmup_steps))
                return 0.12 + 0.88 * 0.5 * (1.0 + torch.cos(torch.tensor(progress * 3.1415926535)).item())

            sched_diff = torch.optim.lr_scheduler.LambdaLR(opt_diff, lr_lambda=_lr_lambda)

            data_iter = iter(loader)
            t_start = time.perf_counter()

            for step_i in range(1, steps + 1):
                if self._stop_event.is_set():
                    break

                try:
                    x64, x256, captions = next(data_iter)
                except StopIteration:
                    data_iter = iter(loader)
                    x64, x256, captions = next(data_iter)

                x64 = x64.to(self.device)
                x256 = x256.to(self.device)
                tok_ids, attn_mask = self.tokenizer.encode_batch(list(captions), drop_prob=0.15)
                tok_ids = tok_ids.to(self.device)
                attn_mask = attn_mask.to(self.device)

                self.model.train()
                opt_diff.zero_grad(set_to_none=True)
                diff_loss, metrics = self.scheduler.compute_diffusion_loss(self.model, x64, tok_ids, attn_mask)
                diff_loss.backward()
                grad_norm = float(torch.nn.utils.clip_grad_norm_(diff_params, max_norm=1.0).item())
                opt_diff.step()
                sched_diff.step()

                # Train Super-Resolution network every 2nd step to save CPU while converging cleanly
                sr_val = self.loss_history[-1]["sr_loss"] if self.loss_history else 0.08
                if step_i % 2 == 1:
                    opt_sr.zero_grad(set_to_none=True)
                    tok_clean, mask_clean = self.tokenizer.encode_batch(list(captions), drop_prob=0.0)
                    sr_loss = self.scheduler.compute_sr_loss(
                        self.model,
                        x64,
                        x256,
                        tok_clean.to(self.device),
                        mask_clean.to(self.device),
                    )
                    sr_loss.backward()
                    torch.nn.utils.clip_grad_norm_(sr_params, max_norm=1.0)
                    opt_sr.step()
                    sr_val = float(sr_loss.detach().item())

                with self._lock:
                    self.ema.update(self.model)
                    self.total_steps_trained += 1
                    self.total_samples_seen += int(x64.shape[0])
                    self.run_steps_done = step_i

                if step_i == 1 or step_i % 5 == 0 or step_i == steps:
                    elapsed = max(time.perf_counter() - t_start, 1e-3)
                    sps = round((step_i * batch_size) / elapsed, 1)
                    entry = {
                        "step": self.total_steps_trained,
                        "v_mse": round(metrics["v_mse"], 4),
                        "x0_l1": round(metrics["x0_l1"], 4),
                        "sr_loss": round(sr_val, 4),
                        "grad_norm": round(grad_norm, 3),
                        "lr": round(float(sched_diff.get_last_lr()[0]), 6),
                        "samples_per_sec": sps,
                    }
                    self.loss_history.append(entry)
                    if len(self.loss_history) > 200:
                        self.loss_history = self.loss_history[-200:]

                    if verbose and (step_i % 50 == 0 or step_i == steps or step_i == 1):
                        print(
                            f"[Step {step_i:4d}/{steps}] total={self.total_steps_trained} "
                            f"v_mse={entry['v_mse']:.4f} x0_l1={entry['x0_l1']:.4f} "
                            f"sr={entry['sr_loss']:.4f} sps={sps}"
                        )

                if not verbose and (step_i % 25 == 0 or step_i == steps):
                    val = self.generate(
                        prompt="Verschneite Berge am Bergsee bei Sonnenuntergang mit Sonne",
                        steps=14,
                        guidance_scale=4.2,
                        sampler="ddim",
                        seed=42,
                    )
                    self.latest_val_preview = {
                        "step": self.total_steps_trained,
                        "prompt": val["prompt"],
                        "image_url": val["image_url"],
                    }

            self.checkpoint_source = "live_finetuned" if save_path == self.runtime_checkpoint_path else "base_pretrained"
            self.save_checkpoint(save_path)
        finally:
            self.is_training = False

    def dataset_samples_preview(self, count: int = 8) -> List[Dict[str, object]]:
        samples = []
        for i in range(count):
            s = render_compositional_scene(2026 + i * 31, forced_biome=None)
            _, t256 = np_to_tensors(s.img_256)
            samples.append(
                {
                    "id": i,
                    "biome": s.biome,
                    "sky": s.sky,
                    "caption_de": s.caption_de,
                    "caption_en": s.caption_en,
                    "image_url": to_data_url(tensor_to_png_bytes(t256)),
                }
            )
        return samples

    def add_custom_training_image(self, pil_img: Image.Image, caption: str) -> Dict[str, object]:
        ds = self.ensure_dataset()
        return ds.add_custom_sample(pil_img, caption)

    def status(self) -> Dict[str, object]:
        params = self.ema.shadow.parameter_breakdown()
        return {
            "device": str(self.device),
            "cpu_threads": torch.get_num_threads(),
            "is_training": self.is_training,
            "run_steps_done": self.run_steps_done,
            "target_steps": self.target_steps,
            "total_steps_trained": self.total_steps_trained,
            "total_samples_seen": self.total_samples_seen,
            "checkpoint_source": self.checkpoint_source,
            "parameters": params,
            "custom_samples": (len(self.dataset.custom_items) // 8) if self.dataset else 0,
            "loss_history": self.loss_history[-80:],
            "latest_val_preview": self.latest_val_preview,
        }
