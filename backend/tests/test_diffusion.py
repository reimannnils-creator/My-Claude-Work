"""Comprehensive unit, integration, API, and model-quality tests for AetherDiff-1."""

from __future__ import annotations

import base64
import io
import math
import tempfile
import unittest
from pathlib import Path

import numpy as np
import torch
from fastapi.testclient import TestClient
from PIL import Image

from backend.diffusion.architecture import AetherDiffSystem, EMA
from backend.diffusion.dataset import (
    BIOME_CONFIGS,
    CompositionalDiffusionDataset,
    np_to_tensors,
    render_compositional_scene,
    tensor_to_png_bytes,
)
from backend.diffusion.scheduler import CosineDiffusionScheduler, alpha_sigma_from_phi, time_to_phi
from backend.diffusion.tokenizer import AetherTokenizer, NULL_ID
from backend.diffusion.trainer import AetherEngine


class AetherDiffusionTests(unittest.TestCase):
    def test_trigonometric_schedule_variance_preservation(self):
        t = torch.linspace(0.0, 1.0, 50)
        phi = time_to_phi(t)
        alpha, sigma = alpha_sigma_from_phi(phi)
        unity = alpha ** 2 + sigma ** 2
        self.assertTrue(torch.allclose(unity, torch.ones_like(unity), atol=1e-5))
        self.assertGreater(float(alpha[0]), 0.999)
        self.assertGreater(float(sigma[-1]), 0.999)

        # Verify SNR curve decreases monotonically from t=0 to t=1
        sched = CosineDiffusionScheduler(AetherTokenizer())
        curve = sched.schedule_curve(25)
        snrs = [pt["snr_db"] for pt in curve]
        self.assertEqual(snrs, sorted(snrs, reverse=True))

    def test_bilingual_compound_tokenizer(self):
        tok = AetherTokenizer()
        enc_de = tok.encode("Verschneite Alpengipfel am Bergsee bei Sonnenuntergang")
        self.assertIn("snow", enc_de.matched_concepts)
        self.assertIn("mountains", enc_de.matched_concepts)
        self.assertIn("lake", enc_de.matched_concepts)
        self.assertIn("sunset", enc_de.matched_concepts)
        self.assertTrue(bool(enc_de.attention_mask[0]))

        enc_en = tok.encode("Cyberpunk city skyline at night with glowing neon")
        self.assertIn("cyberpunk", enc_en.matched_concepts)
        self.assertIn("city", enc_en.matched_concepts)
        self.assertIn("night", enc_en.matched_concepts)
        self.assertIn("neon", enc_en.matched_concepts)

        null_enc = tok.encode_null()
        self.assertEqual(int(null_enc.token_ids[1].item()), NULL_ID)
        self.assertEqual(null_enc.matched_concepts, [])

        # Verify CFG dropout produces null tokens when drop_prob=1.0
        ids_drop, _ = tok.encode_batch(["Sonnenuntergang", "Nordlichter"], drop_prob=1.0)
        self.assertTrue(torch.all(ids_drop[:, 1] == NULL_ID))

    def test_all_compositional_dataset_biomes_and_custom_samples(self):
        for idx, biome in enumerate(BIOME_CONFIGS):
            sample = render_compositional_scene(500 + idx * 13, forced_biome=biome)
            self.assertEqual(sample.img_256.shape, (256, 256, 3))
            self.assertGreaterEqual(float(sample.img_256.min()), 0.0)
            self.assertLessEqual(float(sample.img_256.max()), 1.0)
            self.assertTrue(len(sample.caption_de) > 5)
            self.assertTrue(len(sample.caption_en) > 5)

            t64, t256 = np_to_tensors(sample.img_256)
            self.assertEqual(tuple(t64.shape), (3, 64, 64))
            self.assertEqual(tuple(t256.shape), (3, 256, 256))
            self.assertGreaterEqual(float(t64.min()), -1.01)
            self.assertLessEqual(float(t64.max()), 1.01)

        ds = CompositionalDiffusionDataset(num_base_samples=4)
        self.assertEqual(len(ds), 4)
        custom_img = Image.fromarray(np.full((128, 128, 3), 180, dtype=np.uint8), mode="RGB")
        info = ds.add_custom_sample(custom_img, "Goldener Sonnenuntergang")
        self.assertEqual(info["custom_count"], 1)
        self.assertEqual(len(ds), 12)  # 4 base + 8x weighted custom sample

    def test_end_to_end_gradients_and_sampling(self):
        tok = AetherTokenizer()
        sched = CosineDiffusionScheduler(tok)
        system = AetherDiffSystem()

        s1 = render_compositional_scene(42, forced_biome="alpine_lake", forced_sky="sunset")
        s2 = render_compositional_scene(99, forced_biome="cyberpunk_city", forced_sky="night")
        x64_1, x256_1 = np_to_tensors(s1.img_256)
        x64_2, x256_2 = np_to_tensors(s2.img_256)

        batch_64 = torch.stack([x64_1, x64_2], dim=0)
        batch_256 = torch.stack([x256_1, x256_2], dim=0)
        ids, mask = tok.encode_batch([s1.caption_de, s2.caption_en])

        loss_diff, metrics = sched.compute_diffusion_loss(system, batch_64, ids, mask)
        self.assertFalse(math.isnan(float(loss_diff.item())))
        self.assertGreater(metrics["v_mse"], 0.0)
        loss_diff.backward()

        # Verify real backpropagation reaches both TextTransformerEncoder and AetherUNet on step 1
        text_grad_norm = sum(
            float(p.grad.norm().item()) for p in system.text_encoder.parameters() if p.grad is not None
        )
        unet_grad_norm = sum(
            float(p.grad.norm().item()) for p in system.unet.parameters() if p.grad is not None
        )
        self.assertGreater(text_grad_norm, 0.0)
        self.assertGreater(unet_grad_norm, 0.0)

        # Verify Super-Resolution gradient flow
        loss_sr = sched.compute_sr_loss(system, batch_64, batch_256, ids, mask)
        loss_sr.backward()
        sr_grad_norm = sum(
            float(p.grad.norm().item()) for p in system.sr_net.parameters() if p.grad is not None
        )
        self.assertGreater(sr_grad_norm, 0.0)

        # Verify all 3 samplers + Cross-Attention map recording from pure Gaussian noise
        for sampler_name in ("heun", "ddim", "ddpm"):
            out = sched.sample(
                system=system,
                prompt="Nordlichter über Bergen am See",
                steps=6,
                guidance_scale=3.5,
                sampler=sampler_name,
                seed=77,
                use_super_res=True,
            )
            self.assertEqual(tuple(out["image_64"].shape), (3, 64, 64))
            self.assertEqual(tuple(out["image_256"].shape), (3, 256, 256))
            self.assertFalse(torch.isnan(out["image_256"]).any())
            self.assertGreaterEqual(len(out["trajectory"]), 2)
            self.assertGreaterEqual(len(out["attention_maps"]), 1)

        # Verify deterministic reproducibility with identical seed on DDIM & Heun
        det_a = sched.sample(system, "Alpengipfel am See", steps=6, sampler="ddim", seed=1234, use_super_res=False)
        det_b = sched.sample(system, "Alpengipfel am See", steps=6, sampler="ddim", seed=1234, use_super_res=False)
        self.assertTrue(torch.allclose(det_a["image_64"], det_b["image_64"], atol=1e-5))

        # Verify SDEdit img2img conditioning runs cleanly
        img2img = sched.sample(
            system=system,
            prompt="Sonnenuntergang über Bergen",
            steps=6,
            sampler="heun",
            seed=55,
            init_image_64=x64_1.unsqueeze(0),
            strength=0.65,
            use_super_res=True,
        )
        self.assertEqual(tuple(img2img["image_256"].shape), (3, 256, 256))

    def test_ema_warmup_and_checkpoint_roundtrip(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            ckpt_path = tmp_path / "test_ckpt.pt"
            engine = AetherEngine(base_checkpoint_path=ckpt_path, runtime_dir=tmp_path / "rt", device="cpu")
            engine.ema.update(engine.model)
            self.assertEqual(engine.ema.updates, 1)

            engine.total_steps_trained = 42
            engine.total_samples_seen = 672
            engine.save_checkpoint(ckpt_path)
            self.assertTrue(ckpt_path.exists())

            reloaded = AetherEngine(base_checkpoint_path=ckpt_path, runtime_dir=tmp_path / "rt2", device="cpu")
            self.assertEqual(reloaded.total_steps_trained, 42)
            self.assertEqual(reloaded.total_samples_seen, 672)
            self.assertEqual(reloaded.ema.updates, 42)
            self.assertEqual(reloaded.checkpoint_source, "base_pretrained")

    def test_fastapi_endpoints_end_to_end(self):
        from backend.main import app

        client = TestClient(app)

        health = client.get("/api/health")
        self.assertEqual(health.status_code, 200)
        h_json = health.json()
        self.assertEqual(h_json["status"], "ok")
        self.assertGreater(h_json["parameters"]["total"], 1_000_000)

        arch = client.get("/api/model/architecture")
        self.assertEqual(arch.status_code, 200)
        self.assertEqual(arch.json()["name"], "AetherDiff-1")
        self.assertEqual(len(arch.json()["layers"]), 8)

        fwd = client.post("/api/forward-noise", json={"biome_seed": 2026})
        self.assertEqual(fwd.status_code, 200)
        self.assertEqual(len(fwd.json()["frames"]), 6)

        ds_prev = client.get("/api/train/dataset-preview")
        self.assertEqual(ds_prev.status_code, 200)
        self.assertEqual(len(ds_prev.json()["samples"]), 8)

        gen = client.post(
            "/api/generate",
            json={
                "prompt": "Verschneite Berge am Bergsee bei Sonnenuntergang",
                "steps": 6,
                "guidance_scale": 4.0,
                "sampler": "ddim",
                "seed": 42,
                "use_super_res": True,
                "save_gallery": True,
            },
        )
        self.assertEqual(gen.status_code, 200)
        g_json = gen.json()
        self.assertTrue(g_json["image_url"].startswith("data:image/png;base64,"))
        raw_png = base64.b64decode(g_json["image_url"].split(",", 1)[1])
        pil = Image.open(io.BytesIO(raw_png))
        self.assertEqual(pil.size, (256, 256))
        self.assertEqual(pil.mode, "RGB")

        # Clean up test gallery item
        del_res = client.delete(f"/api/gallery/{g_json['id']}")
        self.assertEqual(del_res.status_code, 200)


class TrainedCheckpointQualityTests(unittest.TestCase):
    """Verifies the real trained AetherDiff-1 checkpoint when present on disk."""

    CKPT = Path(__file__).resolve().parents[1] / "checkpoints" / "aetherdiff_base.pt"

    def test_trained_checkpoint_convergence_and_prompt_conditioning(self):
        if not self.CKPT.exists():
            self.skipTest("Base checkpoint not yet trained")

        with tempfile.TemporaryDirectory() as tmp:
            engine = AetherEngine(base_checkpoint_path=self.CKPT, runtime_dir=Path(tmp), device="cpu")
            self.assertGreaterEqual(engine.total_steps_trained, 100)
            self.assertTrue(len(engine.loss_history) >= 5)

            # Verify loss actually decreased during training
            first_loss = engine.loss_history[0]["v_mse"]
            last_loss = engine.loss_history[-1]["v_mse"]
            self.assertLess(last_loss, first_loss)

            # Generate 3 semantically distinct scenes with the SAME Gaussian noise seed
            # to prove the text encoder & cross-attention genuinely steer pixel synthesis!
            prompts = {
                "sunset_mountains": "Verschneite Alpengipfel am Bergsee bei Sonnenuntergang mit Sonne",
                "cyberpunk_night": "Cyberpunk Stadt Skyline bei Nacht mit Neonlichtern",
                "tropical_day": "Tropischer Palmenstrand am türkisen Meer bei sonnigem Tag",
            }
            tensors = {}
            for key, prompt in prompts.items():
                out = engine.scheduler.sample(
                    system=engine.ema.shadow,
                    prompt=prompt,
                    steps=16,
                    guidance_scale=4.5,
                    sampler="heun",
                    seed=42,
                    use_super_res=True,
                )
                img = out["image_256"]
                self.assertEqual(tuple(img.shape), (3, 256, 256))
                self.assertFalse(torch.isnan(img).any())
                # Non-degenerate image variance (not collapsed to flat constant color)
                self.assertGreater(float(img.std().item()), 0.12)
                # Valid PNG encoding
                png = tensor_to_png_bytes(img)
                self.assertGreater(len(png), 5_000)
                tensors[key] = img

            # Same initial noise + different prompts (including bright-vs-bright) must produce distinct images
            diff_12 = float((tensors["sunset_mountains"] - tensors["cyberpunk_night"]).abs().mean().item())
            diff_23 = float((tensors["cyberpunk_night"] - tensors["tropical_day"]).abs().mean().item())
            diff_13 = float((tensors["sunset_mountains"] - tensors["tropical_day"]).abs().mean().item())
            self.assertGreater(diff_12, 0.15)
            self.assertGreater(diff_23, 0.15)
            self.assertGreater(diff_13, 0.15)


if __name__ == "__main__":
    unittest.main()
