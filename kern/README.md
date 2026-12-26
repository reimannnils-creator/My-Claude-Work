# Kern – ein komplett eigenes Sprachmodell

Kern ist ein Chat- und Programmier-Sprachmodell, das **vollständig von Grund auf** gebaut und
trainiert wurde: eigener Tokenizer, eigene Transformer-Architektur, eigener Trainingscode, eigene
Gewichte. Es steckt **kein** fremdes Modell darin (kein GPT, Llama, Qwen, Gemma, Mistral oder Claude).

> **Ehrliche Einordnung.** Das alte Claude 3 Haiku erreicht MMLU 75,2 % und HumanEval 75,9 %.
> Ein Modell dieser Klasse von Grund auf zu trainieren kostet nach heutigen offenen Rezepten
> grob 3·10²³–8·10²³ FLOPs, also etwa **0,4 bis 3,5 Millionen Dollar** an gemieteter GPU-Zeit.
> Kern wurde mit kostenloser Rechenzeit trainiert (Kaggle, rund 10.000-mal weniger). Es spricht
> flüssig kurze Sätze auf Deutsch und Englisch und kennt Code-Muster, erfindet aber häufig Fakten
> und ist kein verlässlicher Programmierassistent. Die gemessenen Werte stehen unten.

## Was drin ist

| Baustein | Datei | Kurz |
|---|---|---|
| Tokenizer | `kern/tokenizer.py` | Byte-Level-BPE, 49.152 Token, selbst trainiert auf EN/DE/Code/Mathe; 4,5 Zeichen/Token für Deutsch und Englisch |
| Modell | `kern/model_torch.py`, `kern/model_jax.py` | Decoder-Transformer: RMSNorm, QK-Norm, RoPE, SwiGLU, keine Biases (Qwen3-kompatible Bauweise) |
| Training | `kern/train_torch.py` (GPU, DDP), `kern/train.py` (TPU, JAX, FSDP) | eigener Muon-Optimierer, Warmup-Stable-Decay, bitgenaues Fortsetzen |
| Daten | `kern/data.py`, `kaggle/jobs/data_job.py` | Streaming von Hugging Face, Tokenisierung, Mischung mit Abkühlphase |
| Chat-Training | `kern/sft_data.py`, `kern/identity.py` | 14 offene Quellen + Identitätsdaten aus Vorlagen |
| Chat-App | `kern/server.py`, `kern/web/index.html`, `kern/chat.py` | Offline-Weboberfläche, OpenAI-kompatible API, Terminal-Chat |
| Export | `kern/export.py` | Hugging Face, GGUF (llama.cpp), Ollama-Modelfile |
| Benchmarks | `kern/evals.py` | HellaSwag, ARC, MMLU (EN/DE), GSM8K, HumanEval, Bits pro Byte |

Details zu Schnittstellen und Mathematik: [DESIGN.md](DESIGN.md).

## Schnellstart

Voraussetzung: Python 3.10+, `pip install numpy torch regex` (für den Export zusätzlich `pip install gguf`).

```bash
cd kern
# Web-Chat (http://127.0.0.1:8000)
python -m kern serve --model PFAD/ZUM/MODELL
# Chat im Terminal
python -m kern chat --model PFAD/ZUM/MODELL
# eine einzelne Frage
python -m kern chat --model PFAD/ZUM/MODELL "Erkläre mir Rekursion in zwei Sätzen."
```

Ein Modellverzeichnis enthält `config.json`, `params.npz` (oder `kern.safetensors`) und `tokenizer.json`.

### Mit Ollama

```bash
python -m kern.export --model PFAD/ZUM/MODELL --out export --formats gguf --quant q8_0,q4_k_m
cd export/gguf
ollama create kern -f Modelfile
ollama run kern
```

Die Kern-Weboberfläche kann auch Ollama als Motor nutzen:
`python -m kern serve --backend openai --base-url http://localhost:11434/v1 --remote-model kern`.

### Mit Hugging Face transformers

`python -m kern.export --model PFAD --out export --formats hf` erzeugt ein Verzeichnis, das
`AutoModelForCausalLM.from_pretrained("export/hf")` als `Qwen3ForCausalLM` lädt (Chat-Vorlage ChatML).

## Selbst weitertrainieren

Alles läuft als Kaggle-Jobs (kostenlos: 30 h GPU und 20 h TPU pro Woche):

1. `kaggle/jobs/tokenizer_job.py` – Tokenizer trainieren (CPU)
2. `kaggle/jobs/data_job.py` – Daten tokenisieren (CPU, parallel je Domäne)
3. `kaggle/jobs/pretrain_gpu_job.py` – Vortraining auf 2× T4, setzt automatisch am letzten Checkpoint fort
4. `kaggle/jobs/sft_job.py` – Chat-Daten bauen, danach Chat-Training mit `--sft`
5. `python -m kern.evals` – Benchmarks

`kaggle/build_kernel.py` bettet das Paket in ein einzelnes Kaggle-Skript ein, `kaggle/push.py` schickt
es ab (`--acc gpu|tpu|cpu`), `kaggle/watch.py` zeigt das Live-Log. Die Modellgröße wählt man mit
`--preset` (`d12`, `d16`, `d20`, `d24`); mehr Rechenzeit ergibt direkt ein stärkeres Modell.

## Daten und Lizenzen

Vortraining (nur von Menschen geschriebene Texte):
FineWeb-Edu (ODC-By), FineWeb2-HQ Deutsch (ODC-By), FinePDFs-Edu Deutsch (ODC-By), deutsche Wikipedia
über FineWiki (CC-BY-SA 4.0), Python-Edu (ODC-By), Stack-Edu aus Common Pile (nur Repos mit freien
Lizenzen), OpenCoder-Code-Webseiten, FineMath (ODC-By).

Chat-Training: von Menschen geschriebene Daten (OpenAssistant oasst2, Aya) und frei lizenzierte Daten,
die von **offenen** Modellen erzeugt wurden (u. a. EuroMultiSynth-Instruct/Gemma, smoltalk/Qwen,
self-oss-instruct, OpenCoder). Ausgeschlossen sind Daten von GPT, Claude und Llama 3.1.
Teile der Chat-Daten wurden mit Qwen erzeugt: *Built with Qwen*.

Die Gewichte von Kern selbst sind trotzdem zu 100 % eigenes Training von zufälligen Startwerten.

## Ergebnisse

*(wird nach dem Training ergänzt)*
