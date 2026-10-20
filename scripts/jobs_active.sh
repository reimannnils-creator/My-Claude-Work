# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
# Runde 2 (Qualitätsverbesserung): Akustikmodell und GAN-Vokoder weitertrainieren.
ensure am_main 1 $PY -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 1 --max-hours 7.5
