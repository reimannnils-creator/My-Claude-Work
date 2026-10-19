# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
ensure stt_main 2 $PY -m stimme.stt.train --config configs/stt_main.json --run stt_main --threads 2 --max-hours 6
ensure am_main 1 $PY -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 1 --max-hours 4.5
ensure vocoder_gan 1 $PY -m stimme.tts.train_vocoder --run vocoder_gan --threads 1 --max-hours 3.5 --stage gan --init /home/user/stimme-data/runs/vocoder_mel/ckpt_last.pt --config configs/vocoder_main.json --mel-source /home/user/stimme-data/runs/am_mels
