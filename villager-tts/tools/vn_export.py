"""Export a fine-tuned checkpoint to a Piper .onnx voice (+ .onnx.json).

    python tools/vn_export.py CHECKPOINT.ckpt OUT.onnx CONFIG.onnx.json

Wraps piper.train.export_onnx with the classic TorchScript exporter (torch >= 2.9 defaults to the
dynamo exporter, which cannot trace the VITS generator).
"""
import shutil, sys

import torch

_export = torch.onnx.export


def _classic(*args, **kwargs):
    kwargs.setdefault("dynamo", False)
    return _export(*args, **kwargs)


torch.onnx.export = _classic

if __name__ == "__main__":
    ckpt, out, cfg = sys.argv[1:4]
    sys.argv = [sys.argv[0], "--checkpoint", ckpt, "--output-file", out]
    from piper.train.export_onnx import main
    main()
    shutil.copy(cfg, out + ".json")
    print("->", out)
