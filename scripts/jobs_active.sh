# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
# Runde 2 (Qualitätsverbesserung): Akustikmodell und GAN-Vokoder weitertrainieren.
# Englische Stimme (docs/TTS_ENGLISH.md): Vokoder-Stufe mel auf LJSpeech, Warmstart aus dem deutschen SF-Vokoder
# (vocoder_en_mel fertig: Stufe mel auf LJSpeech-Mels, val mel-L1 0,160)
# Englischer Aligner (Zeichen-CTC), Warmstart aus dem deutschen Aligner (nur der Ausgabekopf ist neu)
# (aligner_en fertig: PER 15,7 %, Dauern extrahiert)
# Englisches Akustikmodell: Warmstart aus models/tts/am.pt (Vergleich warm vs. scratch: warm gewinnt, docs/TTS_ENGLISH.md)
ensure am_en 2 $PY -m stimme.tts.train_am --config configs/tts_am_en.json --run am_en --threads 2 --max-hours 2.4 --lang en --data /home/user/stimme-data/tts_en --init /home/user/My-Claude-Work/models/tts/am.pt
# Englischer Vokoder, Stufe gan auf echten Mels (dann Feintuning auf AM-Mels: docs/TTS_ENGLISH.md)
# (vocoder_en_gan fertig: 3991 Schritte)
# Englischer Vokoder: GAN-Feintuning mit AM-Mels (Zwischenstand des Akustikmodells, make_am_mels --lang en)
ensure vocoder_en_am1 2 $PY -m stimme.tts.train_vocoder --run vocoder_en_am1 --threads 2 --max-hours 0.9 --stage gan --config configs/vocoder_sf.json --data /home/user/stimme-data/tts_en --init /home/user/stimme-data/runs/vocoder_en_gan/ckpt_last.pt --mel-source /home/user/stimme-data/runs/am_mels_en1
