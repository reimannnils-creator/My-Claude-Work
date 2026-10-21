# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
# Runde 2 (Qualitätsverbesserung): Akustikmodell und GAN-Vokoder weitertrainieren.
# Englische Stimme (docs/TTS_ENGLISH.md): Vokoder-Stufe mel auf LJSpeech, Warmstart aus dem deutschen SF-Vokoder
ensure vocoder_en_mel 2 $PY -m stimme.tts.train_vocoder --run vocoder_en_mel --threads 2 --max-hours 1.2 --stage mel --config configs/vocoder_sf.json --data /home/user/stimme-data/tts_en --init /home/user/stimme-data/runs/vocoder_sfgan/ckpt_last.pt --set optim.lr=0.0004
# Englischer Aligner (Zeichen-CTC), Warmstart aus dem deutschen Aligner (nur der Ausgabekopf ist neu)
ensure aligner_en 2 $PY -m stimme.tts.train_aligner --run aligner_en --threads 2 --max-hours 0.85 --lang en --data-dir /home/user/stimme-data/tts_en --d-model 128 --layers 3 --c-front 64 --dropout 0 --batch-frames 3500 --lr 0.001 --ckpt-every-s 200 --init /home/user/stimme-data/runs/aligner2/ckpt_best.pt
