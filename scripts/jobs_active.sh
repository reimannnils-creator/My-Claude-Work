# Aktive Trainingsläufe (ensure <name> <threads> <befehl...>); wird von scripts/resume_all.sh gelesen.
ensure stt_main 2 $PY -m stimme.stt.train --config configs/stt_main.json --run stt_main --threads 2 --max-hours 6
ensure aligner2 1 $PY -m stimme.tts.train_aligner --run aligner2 --threads 1 --max-hours 1.25 --d-model 128 --layers 3 --c-front 64 --dropout 0.0 --batch-frames 1800 --lr 1e-3
ensure vocoder_mel 1 $PY -m stimme.tts.train_vocoder --run vocoder_mel --threads 1 --max-hours 5 --stage mel --config configs/vocoder_main.json
