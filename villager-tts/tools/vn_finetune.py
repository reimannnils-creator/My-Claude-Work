"""Fine-tune a Piper voice on the Villager-News lines (CPU is enough, it just takes hours).

    python tools/vn_finetune.py fit --data.csv_path WORK/metadata.csv --data.audio_dir WORK/ref \
        --data.cache_dir WORK/cache --data.config_path WORK/villager.onnx.json --data.voice_name villager \
        --data.espeak_voice en-us --data.trim_silence false --model.warmstart_ckpt lessac.ckpt \
        --model.mos_metric none --trainer.accelerator cpu --trainer.default_root_dir WORK/run

Same as `python -m piper.train` (piper-tts 1.8) but with checkpoints that work without the MOS predictor:
the best 3 by val_mel, the last one, and one every 10 epochs. Needs torch, lightning and the
monotonic_align core (the wheel ships no compiled one; see docs/villager_news.md).
"""
import logging
import time

import torch
from lightning.pytorch.callbacks import Callback, ModelCheckpoint
from piper.train.__main__ import VitsLightningCLI
from piper.train.vits.dataset import VitsDataModule
from piper.train.vits.lightning import VitsModel


class StepTimer(Callback):
    def __init__(self):
        self.t = None

    def on_train_batch_start(self, trainer, pl_module, batch, batch_idx):
        self.t = time.time()

    def on_train_batch_end(self, trainer, pl_module, outputs, batch, batch_idx):
        if batch_idx % 20 == 0:
            m = trainer.callback_metrics
            print(f"epoch {trainer.current_epoch} step {trainer.global_step} {time.time() - self.t:.1f}s/batch "
                  f"mel {float(m.get('train_mel', float('nan'))):.3f}", flush=True)


def main():
    logging.basicConfig(level=logging.INFO)
    torch.set_num_threads(4)
    callbacks = [
        ModelCheckpoint(monitor="val_mel", mode="min", save_top_k=3, save_last=True,
                        filename="epoch={epoch}-val_mel={val_mel:.4f}", auto_insert_metric_name=False),
        ModelCheckpoint(every_n_epochs=10, save_top_k=-1, filename="periodic-{epoch}"),
        StepTimer(),
    ]
    VitsLightningCLI(VitsModel, VitsDataModule, trainer_defaults={"max_epochs": -1, "callbacks": callbacks})


if __name__ == "__main__":
    main()
