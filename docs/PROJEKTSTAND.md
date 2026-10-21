# Projektstand (laufend gepflegt vom Orchestrator)

Stand: siehe letzter Git-Commit. Dieses Dokument erlaubt, nach Unterbrechung/Kontextverlust nahtlos weiterzumachen.

## Umgebung
* venv `/home/user/.venv-stimme/bin/python`, Daten `$STIMME_DATA=/home/user/stimme-data` (nicht im Repo), Hardware 4 Kerne AMX-bf16, keine GPU.
* Lange Jobs nur über `scripts/run_bg.sh <name> <threads> <cmd…>`; Logs `runs/<name>/stdout.log|log.txt|metrics.jsonl`.
* Auto-Commit-Hintergrundschleife sichert WIP alle 5 min (Skript im Scratchpad); Feature-Branch `claude/amazing-ptolemy-1evvm6`.

## Daten (fertig)
* TTS: Thorsten TV-2022.10-Neutral → 12 441 Äußerungen, 11,19 h (`tts/`). STT: MLS-DE 97,2 h Train/52 Sprecher, Dev/Test je 1000 (`stt/`, sprecherdisjunkt).
* LM-Korpus v1 (alter Normalisierer) `text/`, v2 (finaler Normalisierer) wird in `text_v2/` gebaut (Lauf `lm_v2`) → danach `text_v2/lm.bin` statt `text/lm_w2.bin` verwenden.

## Läufe
| Lauf | Start | Threads | Zweck |
|---|---|---|---|
| `stt_main` | 09:30 | 2 | Conformer-CTC d=256/L12, 6×, BPE-256, 7,5 h (endet ~17:00). Kontrolle: Plateau (Dev-CER<99 %) nach 40–60 min, sonst Neustart mit `--set optim.lr=0.0008` |

## Offene Integrationspunkte (aus Agenten-Berichten)
* Server-WS: am Sitzungsende `session.flush()` statt `finalize().text` senden (sonst doppelter Text).
* `Recognizer` soll alle `decode.json`-Schlüssel an `CTCBeamSearch` durchreichen (oov_penalty, oov_char_penalty, top_k).
* `eval_tts.py`: Pausen-IDs über `phonemes.PAUSE_IDS`/`STRESS_IDS` statt `not alnum`.
* Dekoder-Parameter (lm_weight, word_bonus, oov_*) erst am echten Modell mit `scripts/tune_decoder.py` abstimmen.

## Update 14:15
* Maschine wird im Leerlauf angehalten/neu gestartet → Läufe laufen nur, solange die Sitzung aktiv ist (Monitor-Keepalive nutzen: Schleife `sleep 600; scripts/resume_all.sh`).
* Aligner fertig (PER 19 %), Dauern neu extrahiert (12 395 ok). `am_main` läuft (1 Thread, 4,5 h). Vokoder `vocoder_mel` lernt Tonhöhe (F0-Korr. 0,991 nach 50 min), kein Quelle-Filter-Vokoder nötig.
* Nächste Schritte: STT-Dev-Eval, LM v2 (`text_v2/lm.bin`) beim Export verwenden, Vokoder-Feintuning auf AM-Mels, Review, Doku.

## Update 2026-10-21 – englische Stimme (`ljspeech`), Details: `docs/TTS_ENGLISH.md`
* 05:50 LJSpeech (HF `MikhailT/lj-speech`) geladen und nach `$STIMME_DATA/tts_en/` konvertiert (`prepare_tts_data.py --lang en --source ljspeech`, 3 min): 13 100 Äußerungen, 23,9 h, F0-Mittel 212 Hz. Roh-Parquet gelöscht.
* Text-Frontend sprachumschaltbar (`stimme/text/frontend.py`, `stimme/text/en/`: Zeichen-Symbole, Normalisierer von Grund auf); Aligner/AM/Daten/Synth/Eval/CLI/Server/UI nehmen `lang`/`voice`.
* 06:00 Aligner `aligner_en` (Warmstart deutsch, 51 min): Val-PER 15,7 %; Dauern 13 063 von 13 100 ok.
* Akustikmodell `am_en` (Warmstart `models/tts/am.pt` schlug scratch klar: tf-mel-L1 0,573 vs 0,646 nach 12 min), 2,27 h; Vokoder `vocoder_en_{mel,gan,am1,am2}` (Quelle-Filter, Warmstart `vocoder_sfgan`).
* Gewichte: `models/tts_en/{am.pt,vocoder_sf.pt}`. Jobs in `scripts/jobs_active.sh` sind abgeschlossen (nur Kommentare).
* 10:10 Englische Stimme fertig (4,4 h Wanduhr): `models/tts_en/am.pt` (25 MB, Test: MCD 6,08 dB, Mel-L1 0,834, F0-Korr. 0,55) und `vocoder_sf.pt` (16 MB; 0,35·`vocoder_en_gan` + 0,65·`vocoder_en_am2`, Gewichtsinterpolation nach Harmonik-Metrik, nicht gehört). Round-trip-Proxy (Aligner als Zeichenerkenner): echte Sprache 19,4 % PER, Synthese derselben Texte 23,5 %, neue Prompts 27,9 %. Natural-Preset `en` aus Statistik kalibriert (`scripts/calibrate_prosody.py`), nicht gehört. AM-Validierung stagniert ab ~1,5 h.
* Tests: `pytest -q -m "not ui"` 1543 passed / 3 skipped, UI 33 passed. Server: `voice` ∈ {thorsten, ljspeech}, sonst 400; CLI `--lang en`; UI-Stimmenauswahl.
