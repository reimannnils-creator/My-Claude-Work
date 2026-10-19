# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
ensure stt_main 2 $PY -m stimme.stt.train --config configs/stt_main.json --run stt_main --threads 2 --max-hours 6
ensure vocoder_mel 1 $PY -m stimme.tts.train_vocoder --run vocoder_mel --threads 1 --max-hours 5 --stage mel --config configs/vocoder_main.json
ensure am_main 1 $PY -m stimme.tts.train_am --config configs/tts_am_main.json --run am_main --threads 1 --max-hours 4.5
