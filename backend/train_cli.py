"""Standalone CLI to train AetherDiff-1 from scratch on CPU or CUDA GPU."""

from __future__ import annotations

import argparse
from pathlib import Path

from .diffusion.trainer import AetherEngine


def main() -> None:
    parser = argparse.ArgumentParser(description="Train AetherDiff-1 Conditional Diffusion Model from scratch")
    parser.add_argument("--steps", type=int, default=900, help="Number of optimizer steps")
    parser.add_argument("--batch-size", type=int, default=20, help="Mini-batch size")
    parser.add_argument("--lr", type=float, default=8e-4, help="Peak AdamW learning rate")
    parser.add_argument("--dataset-size", type=int, default=700, help="Procedural compositional scenes count")
    parser.add_argument("--ema-decay", type=float, default=0.986, help="EMA shadow weight decay")
    parser.add_argument("--device", type=str, default=None, help="Device override (cpu / cuda)")
    parser.add_argument(
        "--output",
        type=str,
        default=str(Path(__file__).resolve().parent / "checkpoints" / "aetherdiff_base.pt"),
        help="Destination checkpoint path",
    )
    parser.add_argument("--fresh", action="store_true", help="Ignore existing checkpoint and train from pure random init")
    args = parser.parse_args()

    out_path = Path(args.output)
    runtime_dir = Path("/tmp/aetherdiff-cli-runtime")
    if args.fresh and out_path.exists():
        out_path.unlink()

    engine = AetherEngine(base_checkpoint_path=out_path, runtime_dir=runtime_dir, device=args.device)
    print(f"[AetherDiff-1 CLI] Device={engine.device} | Params={engine.model.parameter_breakdown()}")
    engine.train_blocking(
        steps=args.steps,
        batch_size=args.batch_size,
        lr=args.lr,
        save_path=out_path,
        num_dataset_samples=args.dataset_size,
        ema_decay=args.ema_decay,
    )
    size_mb = out_path.stat().st_size / (1024 * 1024)
    print(f"[AetherDiff-1 CLI] Saved trained checkpoint to {out_path} ({size_mb:.2f} MB)")


if __name__ == "__main__":
    main()
