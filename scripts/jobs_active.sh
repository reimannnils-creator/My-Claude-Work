# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
# Runde 2 (Qualitätsverbesserung): Akustikmodell und GAN-Vokoder weitertrainieren.
ensure am_main 2 $PY -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 2 --max-hours 7.5
ensure vocoder_gan 2 $PY -m stimme.tts.train_vocoder --run vocoder_gan --threads 2 --max-hours 7.5 --stage gan --init /home/user/stimme-data/runs/vocoder_mel/ckpt_last.pt --config configs/vocoder_main.json --mel-source /home/user/stimme-data/runs/am_mels2
