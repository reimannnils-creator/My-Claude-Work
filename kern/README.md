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
| Chat-Training | `kern/sft_data.py`, `kern/identity.py` | offene Quellen (Tabelle unten) + Aufgaben- und Identitätsvorlagen |
| Chat-App | `kern/server.py`, `kern/web/index.html`, `kern/chat.py` | Offline-Weboberfläche, OpenAI-kompatible API, Terminal-Chat |
| Export | `kern/export.py` | Hugging Face, GGUF (llama.cpp), Ollama-Modelfile, optional Lizenzhinweis |
| Benchmarks | `kern/evals.py`, `kern/skill_evals.py` | HellaSwag, ARC, MMLU (EN/DE), GSM8K, HumanEval, Bits pro Byte; Fähigkeitstests |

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
Gewichte werden Tensor für Tensor geladen. Für 3,5 Mrd. Parameter braucht die CPU rund 14 GB RAM (float32),
eine GPU ab NVIDIA Ampere rund 7 GB (bfloat16). Auf dem eigenen Rechner ist Ollama mit der quantisierten
GGUF-Datei die sparsamere Wahl (q4_k_m rund 2 GB, q8_0 rund 3,7 GB).

Voreinstellungen: keine Wiederholungsstrafe (1,0; wäre sie gesetzt, wirkt sie nur auf neu erzeugte Token),
höchstens 1024 neue Token (Code-Modus der Weboberfläche: 2048) und ein Schleifenschutz, der endlose Wiederholungen abbricht
(`loop_guard`, abschaltbar). SVG- und HTML-Antworten zeigt die Weboberfläche in einer abgeschotteten Vorschau
ohne Netzzugriff.

Fähigkeiten messen (Smalltalk, Wissen, Rechtschreibung, Python, HTML, CSS, JavaScript, Bash, SVG, Identität):
`python -m kern.skill_evals --model PFAD --out faehigkeiten.json --markdown faehigkeiten.md`. Code aus den
Antworten läuft nur in einer abgeschotteten Sandbox (ohne die nötigen Rechte werden diese Aufgaben übersprungen).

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
4. `kaggle/jobs/sft_job.py` – Chat-Daten bauen, danach Chat-Training mit `--sft` (GPU) oder
   `kaggle/run_sft_tpu.py` (TPU)
5. `kaggle/jobs/export_job.py` – Export (GGUF/Ollama/HF) und Vorführung mit echten Fragen
6. `python -m kern.evals` – Benchmarks

Aqua 2.0 (Startmodell aus Spender-Teilen, Heilen auf der TPU): `kaggle/run_pretrain.py init|heal`, siehe
[Ablauf auf Kaggle](#ablauf-auf-kaggle-startmodell-und-heilen).

`kaggle/build_kernel.py` bettet das Paket in ein einzelnes Kaggle-Skript ein, `kaggle/push.py` schickt
es ab (`--acc gpu|tpu|cpu`), `kaggle/watch.py` zeigt das Live-Log. Die Modellgröße wählt man mit
`--preset` (`d12`, `d16`, `d20`, `d24`); mehr Rechenzeit ergibt direkt ein stärkeres Modell.

## Daten und Lizenzen

Vortraining (überwiegend von Menschen geschriebene Texte, dazu ein kleiner Anteil synthetischer englischer
Lehrtexte aus Cosmopedia; beim Heilen 5 %, in der Abkühlmischung 8 %):
FineWeb-Edu (ODC-By), FinePDFs-Edu Deutsch (ODC-By), deutsche Wikipedia über FineWiki (CC-BY-SA 4.0),
Python-Edu (ODC-By), Stack-Edu aus Common Pile (nur Repos mit freien Lizenzen), OpenCoder-Code-Webseiten,
FineMath (ODC-By), Cosmopedia v2 aus HuggingFaceTB/smollm-corpus (Lehrbücher, Blogbeiträge und Geschichten,
erzeugt mit Mixtral-8x7B-Instruct-v0.1; ODC-By laut Datensatzkarte). Gebaut mit `kaggle/build_data.py`.

**Jugendschutz-Filter** (`kern/safety.py`): Web-Korpora enthalten trotz Qualitätsfilter Pornoseiten, auch mit
Minderjährigen. Die frühere deutsche Hauptquelle FineWeb2-HQ wird deshalb nicht mehr verwendet. Alle
Vortrainings- und Chat-Daten laufen durch den Filter, der ganze Dokumente bzw. Gespräche verwirft: bei
eindeutigem Vokabular immer, bei Sexuellem in der Nähe von Kindern oder gehäuft außer in redaktionell
geprüften Quellen (Wikipedia, eigene Vorlagen) und Code. Auch die deutschen Lehr-PDFs laufen streng, denn
niemand hat sie redaktionell geprüft. Treffer werden nur gezählt, nie ausgegeben.

Heil- und Zusatzdaten für Shell, Python, Technikfragen und SVG (Datenkernel `aqua-data-code2`, gebaut mit
`kaggle/build_data_code2.py`, Job `kaggle/jobs/data_code2_job.py`, Plan und Filter in `kern/datajob.py`):

* Shell- und Python-Dateien aus Stack-Edu über Common Pile (`common-pile/stackv2_edu_filtered`); behalten
  wird ein Dokument nur, wenn alle erkannten Lizenzen permissiv sind (MIT, Apache-2.0, BSD, ISC, Unlicense,
  CC0 u. a.; Liste `PERMISSIVE`), ohne Lizenzangabe wird es verworfen. Python: nur gültiger Python-3-Code
  (Python 2 und kaputte Dateien fallen weg, etwa 7 %), ohne Dateien aus Benchmark-Ordnern und ohne Dateien
  mit Aufgaben, Doctests oder Tests aus HumanEval oder dem MBPP-Testteil (die Bewertungsaufgaben lädt der
  Job nur zum Vergleich; in Stack-Edu stehen Kopien davon).
* Fragen, Antworten und Kommentare von unix.stackexchange.com, askubuntu.com, serverfault.com und
  superuser.com über Common Pile (`common-pile/stackexchange`), CC BY-SA (Namensnennung im Abschnitt
  [Datenquellen und Lizenzen](#datenquellen-und-lizenzen)). Nur Fragen, die vor dem 1. Dezember 2022 gestellt
  wurden (danach kamen auf den Seiten KI-Antworten auf), und nur Dokumente, bei denen jede genannte
  Beitragslizenz CC BY-SA oder CC BY ist. Übernommen wird nur der Text, nicht die Autorenliste.
* Icons aus frei lizenzierten Iconify-Sets (npm-Pakete `@iconify-json/<set>`; nur MIT, Apache-2.0, ISC,
  CC0-1.0, BSD und Unlicense; ohne Remix Icon, ohne Logo-, Marken- und Flaggen-Sets), und zwar jeweils die
  letzte Version, die vor dem 20. Juni 2024 auf npm erschien; Lizenz und Urheber stammen aus genau diesem
  Stand. Später aufgenommene Sets fehlen ganz, weil viele davon ganz oder teilweise mit Sprachmodellen erzeugt
  wurden (ein Set beschreibt sich selbst als „mit Claude erweitert“). Welche Sets in welcher Version mit welcher
  Lizenz und Urheberangabe eingeflossen sind, hält der Datenkernel in `sources.json` fest.
* ein kleiner Anteil SVG-Cliparts von OpenClipart (`nyuuzyou/openclipart`, CC0), nur Dateien bis 20 kB und
  nur Bilder, die vor dem 1. Juli 2022 hochgeladen wurden (vor den großen Bildgeneratoren; neuere Uploads sind
  teils als KI-Bilder gekennzeichnet), ohne Einträge mit KI-Hinweis in Titel, Beschreibung oder Schlagwörtern.
  Im Datensatz fehlen die `xlink:href`-Verweise; Bilder, die dadurch kaputt sind (Verläufe ohne Farbstopps,
  `<use>` ohne Ziel, Verweise auf fehlende IDs), werden verworfen.

Namensnennungen gehören in diese Dokumentation, nicht in Antworten des Modells.

Chat-Training: von Menschen geschriebene Daten (OpenAssistant oasst2, Aya) und frei lizenzierte Daten,
die von **offenen** Modellen erzeugt wurden (u. a. EuroMultiSynth-Instruct/Gemma, smoltalk/Qwen,
self-oss-instruct, OpenCodeInstruct). Ausgeschlossen sind Daten von GPT, Claude und Llama 3.1.
Teile der Chat-Daten wurden mit Qwen erzeugt: *Built with Qwen*.

## Datenquellen und Lizenzen

Alle Quellen der Chat-Daten (SFT, Plan v5 in `kern/sft_data.py`, Lader der Zusatzquellen in
`kern/sft_extra.py`). Regel: Die Lizenz muss Training erlauben (kein NC), keine Daten von GPT-, Claude- oder
Llama-3.1-Modellen, von Menschen geschriebene Daten werden bevorzugt. Namensnennungen stehen nur hier und in
`credits.tsv` des SFT-Builds, nie in Modellantworten.

| Quelle (Plan-Name) | Datensatz | Lizenz | Erzeuger |
|---|---|---|---|
| `euromultisynth_de` | openeurollm/EuroMultiSynth-Instruct (de) | Apache-2.0 | Gemma-4-31B (offen) |
| `oasst2_de`, `oasst2_en` | OpenAssistant/oasst2 | Apache-2.0 | Menschen |
| `aya_de`, `aya_en` | CohereLabs/aya_dataset | Apache-2.0 | Menschen |
| `mmlu_de`, `mmlu_en` | cais/mmlu (auxiliary_train) | MIT | Menschen |
| `gsm8k_en` | openai/gsm8k | MIT | Menschen |
| `arc_en` | allenai/ai2_arc | CC BY-SA 4.0 | Menschen |
| `wiki_qa_de`, `wiki_qa_en` | HuggingFaceFW/finewiki (Wikipedia) | CC BY-SA 4.0 | Menschen |
| `spelling_de` | Sätze aus der deutschen Wikipedia (HuggingFaceFW/finewiki), Fehler per Regel | CC BY-SA 4.0 | Menschen + Regeln |
| `spelling_en` | Sätze aus FineWeb-Edu, Fehler per Regel | ODC-By | Menschen + Regeln |
| `smoltalk_rewrite_en`, `smoltalk_constraints_en` | HuggingFaceTB/smoltalk | Apache-2.0 | Qwen2.5-72B-Instruct |
| `self_oss_instruct` | bigcode/self-oss-instruct-sc2-exec-filter-50k | ODC-By | StarCoder2-15B, ausführungsgeprüft |
| `opencodeinstruct` | nvidia/OpenCodeInstruct (nur alle Tests bestanden) | CC BY 4.0 | Qwen2.5-Coder-32B-Instruct (Lösungen, Tests); Aufgaben aus Qwen2.5-32B-Instruct-Vorlagen (OSS-Instruct auf GitHub-Funktionen) und TACO |
| `mbpp` | google-research-datasets/mbpp (train, validation, prompt) | CC BY 4.0 | Menschen |
| `code_contests_py` | deepmind/code_contests (train, Python-3-Lösungen) | CC BY 4.0 | Menschen |
| `tldr_pages_en`, `tldr_pages_de` | tldr-pages (GitHub, `pages/` und `pages.de/`) | CC BY 4.0 | Menschen |
| `nl2bash` | TellinaTool/nl2bash (`data/bash`), streng gefiltert | MIT (Daten) | Menschen |
| `bash_instruct_55k` | F-A-I-L/bash-instruct-55k | Apache-2.0 | Regel-Vorlagen, ausführungsgeprüft |
| `icon_svg` | npm: lucide-static, @tabler/icons, bootstrap-icons, @material-symbols/svg-400 | ISC, MIT, MIT, Apache-2.0 | Icons von Menschen, Prompts aus eigenen Vorlagen |
| `svg_sft_aixon` | aixonlab/svg-sft-v1, nur Zeilen aus SVG Repo und Iconify | je Zeile: MIT, Apache-2.0, ISC, BSD, CC0, Public Domain, CC BY 4.0 | Grafiken von Menschen, Prompts aus Vorlagen (kein LLM) |
| `identity`, `smalltalk`, `shell_basics`, `shell_advanced`, `web_basics`, `python_basics`, `svg_basics` | eigene Vorlagen (`kern/*.py`) | – | eigene Vorlagen, kein LLM |

Namensnennung (CC BY 4.0, Änderungen: Daten in Frage-Antwort-Gespräche umgewandelt, gefiltert und neu formatiert):

* **tldr-pages** – © die Mitwirkenden des tldr-pages-Projekts, <https://github.com/tldr-pages/tldr>,
  Lizenz CC BY 4.0 (<https://creativecommons.org/licenses/by/4.0/>). Platzhalter aufgelöst, Fragen und
  Antworttexte aus eigenen Vorlagen. Auch `bash_instruct_55k` nutzt tldr-Formulierungen als Vorlage.
* **MBPP** (Mostly Basic Python Problems) – Google Research,
  <https://huggingface.co/datasets/google-research-datasets/mbpp>, CC BY 4.0. Lösungen einheitlich formatiert,
  Tests in die Frage übernommen; der Testteil wird nicht trainiert, und Aufgaben aus train, validation und
  prompt, die einer Testaufgabe entsprechen (MBPP hat einige doppelt), fallen weg.
* **CodeContests** – DeepMind, <https://huggingface.co/datasets/deepmind/code_contests>, CC BY 4.0. Die Aufgaben
  stammen ursprünglich von Programmierwettbewerben (u. a. Codeforces, AtCoder, CodeChef, Aizu, HackerEarth); je
  Aufgabe wird eine mittellange, lesbare Python-3-Lösung verwendet.
* **OpenCodeInstruct** – NVIDIA, <https://huggingface.co/datasets/nvidia/OpenCodeInstruct>, CC BY 4.0. Nur Zeilen,
  deren Unit-Tests alle bestanden.
* **svg-sft-v1** – aixonlab, <https://huggingface.co/datasets/aixonlab/svg-sft-v1>. Zeilen mit CC BY 4.0 stammen
  aus SVG Repo (<https://www.svgrepo.com>); Autorin bzw. Autor und Quell-URL jeder verwendeten Grafik schreibt
  `build_sft` nach `credits.tsv` im Ausgabeordner (vollständige Liste des Datensatzes: `attribution_cc_by.tsv`).
  Grafiken neu formatiert (Einrückung, Kommentare und leere Gruppen entfernt).

Weitere Hinweise: ARC (Allen Institute for AI) und die Wikipedia-Texte über FineWiki stehen unter CC BY-SA 4.0
(© die jeweiligen Autorinnen und Autoren); FineWeb-Edu (Hugging Face), FinePDFs-Edu (Hugging Face) und
self-oss-instruct (BigCode) unter ODC-By. Die Icon-Sets bringen ihre Lizenztexte mit Rechteinhabern im
jeweiligen npm-Paket mit (`LICENSE`: Lucide/Feather ISC bzw. MIT, Tabler Icons MIT, Bootstrap Icons MIT,
Material Symbols Apache-2.0); die Icons wurden neu formatiert, unsichtbare Hilfsflächen entfernt, Material
Symbols auf 24 × 24 und `currentColor` gesetzt.

Bewertungsdaten: HumanEval (openai/openai_humaneval, MIT) und der MBPP-Testteil (CC BY 4.0) lädt `build_sft`
nur, um Gespräche mit diesen Aufgaben aus allen Quellen zu verwerfen (`BenchmarkFilter` in `kern/sft_extra.py`,
Anzahl je Quelle in `stats.json` unter `benchmark`); trainiert werden sie nicht.

Bewusst nicht verwendet: OpenCoder opc-sft-stage1 (realuser_instruct aus ShareGPT/WildChat = GPT-Gespräche,
filtered_infinity_instruct aus Infinity-Instruct, largescale_diverse_instruct ohne genanntes Erzeugermodell)
und opc-sft-stage2 (educational_instruct ohne genanntes Erzeugermodell, evol_instruct = Magicoder/GPT),
Magicoder, KodCode (CC BY-NC), MDN-de, text2svg-stack-Captions, NL2SH-ALFA, die Zeilen aus SAgoge und
SVG-Sophia in svg-sft-v1 sowie alles ohne Lizenzangabe. `neulab/tldr` ist durch das Original tldr-pages ersetzt.

Vortrainingsdaten mit Namensnennungspflicht (Datenkernel `aqua-data-code2`, siehe [Daten und Lizenzen](#daten-und-lizenzen)):

* **Stack Exchange** – Beiträge der Nutzerinnen und Nutzer von unix.stackexchange.com, askubuntu.com,
  serverfault.com und superuser.com (Stack-Exchange-Netzwerk), über Common Pile
  (<https://huggingface.co/datasets/common-pile/stackexchange>), lizenziert unter CC BY-SA 2.5, 3.0 bzw. 4.0
  (<https://creativecommons.org/licenses/by-sa/4.0/>). Die Beitragenden stehen bei der jeweiligen Frage auf
  der Seite (Adresse im Feld `metadata.url` des Datensatzes). Änderungen: nur der Text, gefiltert (Fragen vor
  dem 1. Dezember 2022), lange Dokumente gekürzt, tokenisiert.

## Herkunft der Gewichte

Aqua 2.0 übernimmt Teile der Gewichte – 32 der 36 Transformer-Schichten – aus **Qwen3-4B-Base**
(Alibaba Cloud, Qwen-Team, Lizenz **Apache-2.0**); das Modell hat 3,48 Mrd. Parameter. Tokenizer und Vokabular
bleiben eigen:
Embeddings und LM-Kopf werden auf das eigene Vokabular übertragen, danach wird das ganze Modell auf eigenen
Daten weitertrainiert und mit eigenen Chat-Daten feinjustiert (Werkzeug: `kern/donor.py`, das die Lizenz des
Spenders als `DONOR_LICENSE` und den Bericht `donor_report.json` in seinen Ausgabeordner legt).
`kern.train_torch` reicht `DONOR_LICENSE`, `donor_report.json` und eine selbst angelegte `NOTICE` aus dem
Startmodell (`init_from`) bzw. beim Fortsetzen aus dem bisherigen `out/model` ins fertige Modellverzeichnis
weiter; nach Vortraining und Chat-Training liegen sie also wieder neben `params.npz`. In der TPU-Kette erledigen
das die Job-Skripte (`pretrain_tpu_job.py`, `sft_tpu_job.py`), nicht `kern.train` selbst.

### Ablauf auf Kaggle: Startmodell und Heilen

Gebaut wird mit `kaggle/run_pretrain.py` (aus `kern/` heraus); ohne `--push` entsteht nur das Skript.

1. **Startmodell** – `python3 kaggle/run_pretrain.py init --push` startet den CPU-Kernel `aqua-donor-init2`
   (`kaggle/jobs/donor_init_job.py`, Internet an; Quellen: die Datenkernel `aqua-data-*`). Er lädt Qwen3-4B-Base nach `/kaggle/tmp`, behält 32 der 36 Schichten (entfernt
   wird der zusammenhängende Block mit dem kleinsten Winkelabstand, gemessen auf DE/EN/Code aus den
   Datenkerneln), überträgt Embeddings und LM-Kopf auf das eigene Vokabular (`--method mean`: exakte Treffer werden
   kopiert, die übrigen Token aus dem Mittel ihrer Teile im Spender-Tokenizer gebildet) und schreibt `out/model`:
   `params.npz` in bfloat16 (rund 7 GB; die Schichten des Spenders sind ohnehin bf16), `config.json`,
   `tokenizer.json`, `donor_report.json`, `DONOR_LICENSE` und `NOTICE`. Danach misst er auf der CPU bits pro
   Byte je Sprache – für das Startmodell und für den unveränderten Spender, auf Texten aus dem Teil der Daten,
   den das Heilen nie sieht – und erzeugt Greedy-Proben (`out/init_eval.json`, `job.log`). Scheitert die Messung
   des Startmodells oder ist ein Wert nicht endlich, endet der Kernel mit `INIT-STATUS: fehler` und Code 6 (die
   Ausgabe bleibt zum Nachsehen); liegt das mittlere bpb über dem Doppelten des Spenders, gibt es eine deutliche
   Warnung (`qualitaet` in `init_eval.json`). Optionen: `--keep`, `--select block|bi`, `--method omp|mean`,
   `--max-seq-len`, `--params-dtype`, `--set KEY=WERT`.
   Standard ist `mean`. Gemessen am 28.12.2026: mittleres bpb 1,24 gegen 0,68 beim unveränderten Spender
   (Verhältnis 1,81; die frühere OMP-Fassung: 1,78, praktisch gleich). `--method omp` braucht ein Hilfsmodell mit
   unserem Tokenizer (`--helper-kernel`); das frühere war auch auf der entfernten Quelle trainiert.
2. **Heilen** – `python3 kaggle/run_pretrain.py heal --session 1 --push` startet `aqua-heal-1` auf der TPU
   v5e-8 (`kaggle/jobs/pretrain_tpu_job.py`, Konfiguration `HEAL_TRAIN`): AdamW mit Spitzen-Lernrate 5e-5 für
   die Schichten; die ersten 300 Schritte lernen nur Embeddings und Kopf (mit 3e-4, in einem eigenen, billigeren
   Schritt ohne Gewichtsgradienten der Schichten), danach lernen Embeddings und Kopf mit 1e-4 weiter;
   256 × 2048 Token je Schritt; Mischung `HEAL_MIX` (je rund ein Viertel Englisch und Deutsch, dazu Code, Shell,
   Stack-Exchange-Fragen, SVG und Mathe) aus den Datenkerneln `aqua-data-*`. Jede weitere Sitzung
   (`heal --session k --push`) setzt am Checkpoint der vorigen fort – findet sie keinen, bricht sie mit Code 5
   ab, statt still beim Startmodell neu zu beginnen. Das Token-Ziel ist nominal groß, die
   Lernrate bleibt also in der stabilen Phase; die letzte Sitzung bekommt `--total auto`: Ihr Ziel ist so
   gewählt, dass sie im Zeitbudget endet, und Abfall und Abkühlmischung liegen in ihr. Wird die einzige (oder
   letzte) Sitzung ohne `--total auto` gestartet, endet das Heilen ohne Lernraten-Abfall; das Chat-Training hat
   aber seinen eigenen Abfall. Nach jeder Sitzung liegt
   `out/model` vor (bei 3,5 Mrd. Parametern in bfloat16, damit zwei Stände in die 20 GB der Ausgabe passen;
   gerechnet wird mit float32). Grobe Schätzung bei angenommener MFU von 35 %: 0,7 Mrd. Token je Sitzung.
3. **Chat-Training** – `python3 kaggle/run_sft_tpu.py --push --base-kernel aqua-heal-<n> --data-kernel
   <sft-daten> --extra-kernel aqua-donor-init2` (Zeitbudget höchstens so groß wie das TPU-Restkontingent).
   Weitere Sitzungen (`--start 2`) setzen am Checkpoint der vorigen fort; fehlt er, bricht der Job mit Code 5
   ab. In den SFT-Daten steht bei etwa jedem vierten Gespräch ohne eigene Systemanweisung genau die, die Chat,
   Server und Ollama-Modelfile im Einsatz voranstellen.

   **Wächter** (beide TPU-Jobs): Gibt der Trainer 45 Minuten nichts aus (`--idle-limit-min`) oder läuft er über
   das Zeitbudget, wird er vor Kaggles 9-h-Grenze beendet. Liegt ein fortsetzbarer Checkpoint in der Ausgabe,
   endet der Kernel normal (Zeile `WÄCHTER` im Log), sonst mit Code 7. Ebenso nach einem Absturz des Trainers: Ist
   ein Stand gesichert, endet der Kernel normal und meldet `FEHLER` bzw. `SFT-STATUS: Fehler` - dann erst die
   Ursache prüfen.
4. **Export und Vorführung** – `kaggle/jobs/export_job.py` mit `--set FORMATS=auto` (CPU-Kernel, Quelle: die
   SFT-Sitzung). Große Modelle werden nur aus einem fertig trainierten Chat-Stand und nur mit `DONOR_LICENSE`
   exportiert (Zwischenstand trotzdem: beim Bauen `--env AQUA_ALLOW_PARTIAL=1`). Die Antworten auf die
   Beispielfragen stehen in `ERGEBNISSE.md`, gefragt wird wie später im Chat mit der Standard-Systemanweisung. Schneller geht es, die Benchmarks
   (`EVAL_TASKS`, `GEN_TASKS`) in einem zweiten Lauf zu rechnen.

`tests/test_heal_chain.py` prüft die ganze Kette lokal auf der CPU mit einem winzigen Zufalls-Qwen3
(Startmodell → Heilen 1 → Heilen 2 mit `--total auto`).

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
