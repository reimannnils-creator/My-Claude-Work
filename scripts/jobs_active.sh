# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
# Runde 2 (Qualitätsverbesserung): Akustikmodell und GAN-Vokoder weitertrainieren.
# Englische Stimme (docs/TTS_ENGLISH.md): Vokoder-Stufe mel auf LJSpeech, Warmstart aus dem deutschen SF-Vokoder
# (vocoder_en_mel fertig: Stufe mel auf LJSpeech-Mels, val mel-L1 0,160)
# Englischer Aligner (Zeichen-CTC), Warmstart aus dem deutschen Aligner (nur der Ausgabekopf ist neu)
# (aligner_en fertig: PER 15,7 %, Dauern extrahiert)
# Englisches Akustikmodell: Warmstart aus models/tts/am.pt (Vergleich warm vs. scratch: warm gewinnt, docs/TTS_ENGLISH.md)
# (am_en fertig: manuell nach 2,27 h beendet, bestes Val-Mel-L1 bei 2,0 h)
# Englischer Vokoder, Stufe gan auf echten Mels (dann Feintuning auf AM-Mels: docs/TTS_ENGLISH.md)
# (vocoder_en_gan fertig: 3991 Schritte)
# Englischer Vokoder: GAN-Feintuning mit AM-Mels (Zwischenstand des Akustikmodells, make_am_mels --lang en)
# (vocoder_en_am1 fertig: 3815 Schritte)
# Englischer Vokoder: GAN-Feintuning mit den Mels des fertigen Akustikmodells (am_mels_en2)
ensure vocoder_en_am2 3 $PY -m stimme.tts.train_vocoder --run vocoder_en_am2 --threads 3 --max-hours 0.6 --stage gan --config configs/vocoder_sf.json --data /home/user/stimme-data/tts_en --init /home/user/stimme-data/runs/vocoder_en_am1/ckpt_last.pt --mel-source /home/user/stimme-data/runs/am_mels_en2
