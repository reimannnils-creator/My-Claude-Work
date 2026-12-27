# Aqua 2.0 – KI-Assistent für Deutsch, Englisch und Code

Aqua 2.0 ist ein Chat- und Programmier-Sprachmodell mit eigenem Tokenizer, eigenem Trainingscode und
eigener Chat-App, entwickelt von einem privaten Entwickler. **Das Python-Paket heißt weiterhin `kern`**
(Befehle wie `python -m kern serve`, Klassen wie `KernModel`); nur der für Nutzer sichtbare Name des
Modells ist „Aqua 2.0“ (technische Kennung `aqua-2.0`, z. B. für Ollama und Dateinamen).

> **Ehrliche Einordnung.** Das alte Claude 3 Haiku erreicht MMLU 75,2 % und HumanEval 75,9 %.
> Ein Modell dieser Klasse von Grund auf zu trainieren kostet nach heutigen offenen Rezepten
> grob 3·10²³–8·10²³ FLOPs, also etwa **0,4 bis 3,5 Millionen Dollar** an gemieteter GPU-Zeit.
> Dieses Projekt trainiert mit kostenloser Rechenzeit (Kaggle, rund 10.000-mal weniger). Die ersten,
> komplett selbst trainierten Modelle (Arbeitsname „Kern“) sprachen flüssig kurze Sätze auf Deutsch und
> Englisch und kannten Code-Muster, erfanden aber häufig Fakten. Deshalb übernimmt Aqua 2.0 voraussichtlich
> Teile der Gewichte aus einem offenen Modell (siehe [Herkunft der Gewichte](#herkunft-der-gewichte)).
> Die gemessenen Werte stehen unten.

## Was drin ist

| Baustein | Datei | Kurz |
|---|---|---|
| Tokenizer | `kern/tokenizer.py` | Byte-Level-BPE, 49.152 Token, selbst trainiert auf EN/DE/Code/Mathe; 4,5 Zeichen/Token für Deutsch und Englisch |
| Modell | `kern/model_torch.py`, `kern/model_jax.py` | Decoder-Transformer: RMSNorm, QK-Norm, RoPE, SwiGLU, keine Biases (Qwen3-kompatible Bauweise) |
| Training | `kern/train_torch.py` (GPU, DDP), `kern/train.py` (TPU, JAX, FSDP) | eigener Muon-Optimierer, Warmup-Stable-Decay, bitgenaues Fortsetzen |
| Daten | `kern/data.py`, `kaggle/jobs/data_job.py` | Streaming von Hugging Face, Tokenisierung, Mischung mit Abkühlphase |
| Spender-Gewichte | `kern/donor.py` | Teile der Schichten eines offenen Modells übernehmen, Vokabular übertragen |
| Chat-Training | `kern/sft_data.py`, `kern/identity.py` | 14 offene Quellen + Identitätsdaten aus Vorlagen |
| Chat-App | `kern/server.py`, `kern/web/index.html`, `kern/chat.py` | Offline-Weboberfläche, OpenAI-kompatible API, Terminal-Chat |
| Export | `kern/export.py` | Hugging Face, GGUF (llama.cpp), Ollama-Modelfile, optional Lizenzhinweis |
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
cd export/gguf                     # enthält aqua-2.0-q8_0.gguf, aqua-2.0-q4_k_m.gguf und Modelfile
ollama create aqua-2.0 -f Modelfile
ollama run aqua-2.0
```

Die Weboberfläche von Aqua 2.0 kann auch Ollama als Motor nutzen:
`python -m kern serve --backend openai --base-url http://localhost:11434/v1 --remote-model aqua-2.0`.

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

## Herkunft der Gewichte

Geplant ist, Teile der Gewichte – einen Teil der Transformer-Schichten – aus **Qwen3-4B-Base**
(Alibaba Cloud, Qwen-Team, Lizenz **Apache-2.0**) zu übernehmen. Tokenizer und Vokabular bleiben eigen:
Embeddings und LM-Kopf werden auf das eigene Vokabular übertragen, danach wird das ganze Modell auf eigenen
Daten weitertrainiert und mit eigenen Chat-Daten feinjustiert (Werkzeug: `kern/donor.py`, das die Lizenz des
Spenders als `DONOR_LICENSE` und den Bericht `donor_report.json` in seinen Ausgabeordner legt).
`kern.train_torch` reicht `DONOR_LICENSE`, `donor_report.json` und eine selbst angelegte `NOTICE` aus dem
Startmodell (`init_from`) bzw. beim Fortsetzen aus dem bisherigen `out/model` ins fertige Modellverzeichnis
weiter; nach Vortraining und Chat-Training liegen sie also wieder neben `params.npz`.

Bei Weitergabe des Modells gehört ein Lizenzhinweis dazu (Apache-2.0: Lizenztext beilegen, Herkunft und
Änderungen kenntlich machen). Der Export erledigt das auf Wunsch:

```bash
python -m kern.export --model PFAD/ZUM/MODELL --out export \
    --notice-file NOTICE.txt --license-file PFAD/ZUM/MODELL/DONOR_LICENSE --license Apache-2.0
```

`PFAD/ZUM/MODELL` ist das fertig trainierte Modell (oder direkt der Ausgabeordner von `kern.donor`). Dann
bekommt die Hugging-Face-Modellkarte einen Abschnitt „Lizenz und Herkunft“ und `license: apache-2.0` im Kopf,
`hf/` und `gguf/` enthalten `NOTICE` und `LICENSE`, die GGUF-Dateien tragen `general.license`, und das
Ollama-Modelfile trägt beide Texte als `LICENSE` (`ollama show aqua-2.0 --license`). Ohne die Angaben entfällt
das alles. `kaggle/jobs/export_job.py` sucht die Dateien selbst (im Modellverzeichnis, sonst in allen Eingaben)
und formuliert eine fehlende `NOTICE` aus `donor_report.json` (`kern.export.donor_notice`). Beispiel für
`NOTICE.txt` (vor einer Veröffentlichung prüfen):

> Aqua 2.0 enthält Gewichte, die aus Qwen3-4B-Base (Alibaba Cloud, Qwen-Team; Apache License 2.0)
> abgeleitet sind: Eine Auswahl der Transformer-Schichten wurde übernommen, Embeddings und LM-Kopf wurden
> auf ein eigenes Vokabular übertragen, und alle Gewichte wurden weitertrainiert. Lizenztext: `LICENSE`.

Das ist Projektdokumentation für den Entwickler. Das Modell selbst spricht nicht über seine technische
Grundlage (siehe [Identität](#identität)); der Hinweistext landet nie in Systemanweisungen oder Antworten.

## Identität

Aqua 2.0 stellt sich als „Aqua 2.0, ein KI-Assistent, entwickelt von einem privaten Entwickler“ vor
(`kern/identity.py`, Systemanweisung in `kern/chat.py`). Es nennt nie Qwen oder ein anderes Modell als
Grundlage, behauptet aber auch nicht, komplett von Grund auf trainiert zu sein. Auf Fragen nach der
Grundlage („Basierst du auf Qwen/Llama/GPT?“, „Bist du ein Fine-Tune?“) antwortet es weder mit Ja noch
mit Nein, sondern nennt seinen Namen und sagt, dass es zu technischen Details seines Aufbaus und Trainings
nichts Genaueres sagen kann. „Bist du ChatGPT/Claude/Gemini/Copilot?“ verneint es klar, auch in
Umschreibungen („ein umbenanntes ChatGPT?“). Name und Versionsbezeichnung „2.0“ hat der Entwickler gewählt;
eine Vorgeschichte wird nicht erfunden. Details in [DESIGN.md](DESIGN.md#identität).

## Ergebnisse

*(wird nach dem Training ergänzt)*
