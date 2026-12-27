# Aqua 2.0 – Design und Schnittstellen

Aqua 2.0 ist der Name des Modells; das Python-Paket heißt weiterhin `kern` (Module, Klassen wie `KernModel`
und Funktionen wie `kern_system_prompt` bleiben unverändert, umbenannt sind nur für Nutzer sichtbare Namen und
Texte). Eigener Tokenizer, eigener Trainingscode, Qwen3-kompatible Rechenvorschrift; geplant ist, Teile der
Gewichte aus einem offenen Modell zu übernehmen (README, Abschnitt „Herkunft der Gewichte“).

## Paket `kern/` (bestehende Module – nicht umbenennen)

| Modul | Inhalt |
|---|---|
| `kern/config.py` | `ModelConfig` (vocab_size, d_model, n_layers, n_heads, n_kv_heads, head_dim, ffn_dim, max_seq_len, rope_theta, norm_eps, tie_embeddings, …), `PRESETS` ("test", "d8", "d12", "d16", "d20", "d24"), `TrainConfig`. `ModelConfig.from_dict/to_dict`. |
| `kern/tokenizer.py` | `Tokenizer.load(path)`, `.encode(text) -> list[int]` (erzeugt **nie** Spezialtoken), `.decode(ids, skip_special=False)`, `.render_chat(messages, add_generation_prompt=True, with_mask=False)` (ChatML), `.eot_id`, `.im_start_id`, `.im_end_id`, `.pad_id`, `.special(name)`, `.n_regular`, `.vocab_size`, `.token_strings()` (GPT-2-Byte-Unicode-Strings, Spezialtoken am Ende), `.merge_strings()` ("a b"), `.pattern` (Regex = llama.cpp-Pre-Tokenizer **"qwen2"**), `StreamDecoder(tok).push(id) -> str`. Spezialtoken: `<|endoftext|>`, `<|im_start|>`, `<|im_end|>`, `<|pad|>`, `<|tool_call|>`, `<|/tool_call|>`, `<|tool_result|>`, `<|/tool_result|>`, `<|reserved_0..7|>` (IDs = n_regular + Index). |
| `kern/model_torch.py` | `KernModel(cfg)`; `model(tokens, caches=None, pos=0, last_only=False) -> (logits, caches)`; `model.new_cache(batch, max_len, device, dtype)`; `model.loss(inputs, targets, mask)`; `load_model(model_dir, device, dtype) -> (model, cfg)` (liest `config.json` + `params.npz` oder `kern.safetensors`); `jax_to_torch_state`, `torch_to_jax_params`. PyTorch-Namen: `embed.weight`, `layers.{i}.{attn_norm,q_norm,k_norm,mlp_norm}.weight`, `layers.{i}.{wq,wk,wv,wo,w_gate,w_up,w_down}.weight` ([out,in]), `final_norm.weight`, `lm_head.weight` (fehlt bei tie_embeddings). |
| `kern/generate.py` | `generate_stream(model, prompt_ids, max_new_tokens, temperature, top_k, top_p, min_p, repetition_penalty, stop_ids, device, amp_dtype, seed, should_stop)` → Generator neuer Token-IDs; `generate(...) -> list[int]`. |
| `kern/safetensors_io.py` | `save_safetensors(dict[str, np.ndarray], path, metadata=None, bf16=False)`, `load_safetensors(path)`. |
| `kern/data.py` | HF-Streaming (`iter_parquet_texts(repo, file, column)` mit HTTP-Range, `iter_jsonl_gz_texts`, `hf_tree`, `http_get`), Shards (`ShardWriter`, `write_manifest`), Loader (`MixtureLoader`, `RowLoader`), `pack_conversations(examples, row_len, pad_id, out_dir)` → `rows.bin`/`mask.bin`/`rows.json`. |
| `kern/model_jax.py`, `kern/train.py`, `kern/optim.py` | JAX-Training (TPU). Konfiguration aus Checkpoint > `<init_from>/config.json` > `--preset` (+ `--model-json`); AdamW-Gruppen `block`/`norm`/`embed` mit eigenen WSD-Plänen; `extra`: `embed_lr_adamw`, `norm_lr_adamw`, `freeze_backbone_steps` (eingefrorene Gradienten vor dem Clip auf 0), `freeze_train_norms`, `ckpt_params_only`, `rewarm_steps` (Plan-Verschiebung `opt_step_offset`/`opt_rewarm_from` in meta.json), `ckpt_tmp_dir` (anderes Dateisystem: erst vollständig nach `checkpoint.new` kopieren, dann Tausch), `reset_optimizer`, `adam_moments_dtype` (`bfloat16`: m, v in bf16, Rechnung fp32, `adam_moments_rounding` `stochastic`/`nearest`), `muon_momentum_warmup`; `seq_len` ohne Angabe 2048 (höchstens `max_seq_len`); bfloat16 in params.npz/opt.npz wird gelesen; Umgebung `KERN_MEMLOG`, `KERN_NO_CKPT`. |
| `kern/tpu_plan.py` | `estimate(cfg, micro_batch_seqs, ..., moments="fp32"|"bf16")`, `recommend(cfg, global_batch_seqs)`, CLI `python -m kern.tpu_plan --layers 30,32,34 --moments both`: Speicher je Chip (GiB) und Tok/s bei angenommener MFU auf TPU v5e-8 (Schätzung, keine Messung). |
| `kern/train_torch.py` | PyTorch-Training (GPU, DDP). |

### Modell-Mathematik (identisch zu Qwen3)
Pre-Norm. `h = RMSNorm(x)*w`; `q = h Wq`, `k = h Wk`, `v = h Wv`, je Kopf `q = RMSNorm_head(q)*q_norm`, `k = RMSNorm_head(k)*k_norm`
(QK-Norm **vor** RoPE), RoPE Hälften-Rotation (HF `rotate_half`, llama.cpp NEOX, +θ, Basis `rope_theta`), kausale
Softmax-Attention mit Skala 1/sqrt(head_dim), GQA wenn n_kv_heads < n_heads, `x += attn Wo`; `x += W_down(silu(h W_gate) * (h W_up))`;
am Ende `RMSNorm(x)*final_norm`, Logits = `x @ lm_head` (bzw. Embedding transponiert bei tie). Keine Biases, kein Softcap.
`norm_eps` = 1e-6.

### Chat-Format (ChatML)
```
<|im_start|>system\n{system}<|im_end|>\n<|im_start|>user\n{user}<|im_end|>\n<|im_start|>assistant\n{antwort}<|im_end|>\n
```
Generierungs-Prompt endet mit `<|im_start|>assistant\n`; Stopp bei `<|im_end|>` oder `<|endoftext|>`. Kein BOS-Token
(add_bos = false). Eingaben vor dem Kodieren NFC-normalisieren (`unicodedata.normalize("NFC", s)`).

Standard-Jinja-Template (HF `tokenizer_config.json` und GGUF `tokenizer.chat_template`):
```
{% for message in messages %}{{'<|im_start|>' + message['role'] + '\n' + message['content'] + '<|im_end|>' + '\n'}}{% endfor %}{% if add_generation_prompt %}{{ '<|im_start|>assistant\n' }}{% endif %}
```

### Modellverzeichnis (Ausgabe des Trainings)
`config.json` (ModelConfig.to_dict()), `params.npz` (JAX-Namen: `embed`, `layers/wq` [L, D, Q] usw., `final_norm`, `lm_head` [D, V]),
`tokenizer.json` (eigenes Format des Pakets). Optional `kern.safetensors` (PyTorch-Namen).

### Export (`kern/export.py`)
Hugging Face (`Qwen3ForCausalLM`), GGUF (Architektur `qwen3`, `general.name` = "Aqua 2.0") und Ollama-Modelfile.
Dateinamen und Ollama-Name kommen aus dem Modellnamen: `aqua-2.0-<quant>.gguf`, `ollama create aqua-2.0 -f Modelfile`.
Optional `notice` (Text) und `license_file` (`--notice-file`, `--license-file`): Abschnitt „Lizenz und Herkunft“ in
der Modellkarte, `NOTICE`/`LICENSE` in `hf/` und `gguf/`, `LICENSE` im Modelfile – für den Fall, dass Gewichte aus
einem Apache-2.0-Modell stammen; `license_id` (`--license Apache-2.0`) setzt dazu `license:` im Kopf der Modellkarte
und `general.license` in GGUF. `donor_notice(report)` formuliert den Hinweistext aus `donor_report.json`.
Standard: nichts davon. Der Text gelangt nie in Systemanweisungen oder Antworten. Damit die Dateien nach dem Training
noch da sind, kopiert `kern.train_torch` `DONOR_LICENSE`, `NOTICE` und `donor_report.json` aus `init_from` (bzw. beim
Fortsetzen aus dem bisherigen `out/model`) ins neue Modellverzeichnis.

### Identität
Umgesetzt in `kern/identity.py` (Trainingsgespräche) und `kern.chat.default_system_prompt` (Systemanweisung in Chat,
Server und Modelfile, beginnt mit „Du bist Aqua 2.0, ein KI-Assistent.“). Regeln:

1. Name: **Aqua 2.0** – in Texten „Aqua 2.0“ ohne Artikel („Ich bin Aqua 2.0“, „Aqua 2.0 kann …“), technische Kennung
   `aqua-2.0`. Einfach ein KI-Assistent, entwickelt von einem privaten Entwickler (Platzhalter `CREATOR`, Standard
   "einem privaten Entwickler" / "a private developer", deutsch im Dativ).
2. Nennt **nie** Qwen oder ein anderes Modell als Grundlage und sagt nicht, teilweise auf einem anderen Modell aufzubauen.
3. Behauptet aber auch **nicht**, komplett von Grund auf trainiert zu sein, keine fremden Gewichte zu enthalten oder
   „keine Hülle um ein fremdes Modell“ zu sein.
4. Fragen nach der technischen Grundlage („Basierst du auf Qwen/Llama/GPT?“, „Welches Modell steckt in dir?“, „Bist du
   ein Fine-Tune?“, „Wurdest du von Grund auf trainiert?“): weder ja noch nein, sondern „Ich bin Aqua 2.0, entwickelt
   von einem privaten Entwickler; zu technischen Details meines Aufbaus und Trainings kann ich nichts Genaueres
   sagen.“ Dasselbe (kein „Nein“, nur der eigene Name) bei „Bist du Qwen/Llama/Gemma/Mistral/…?“ (offene Modelle,
   `OPEN_AIS`) und „Bist du von Alibaba/Meta/…?“ (`COMPANIES_OPEN`). „Bist du ChatGPT/Claude/Gemini/Copilot?“
   (`CLOSED_AIS`) und „Bist du von OpenAI/Google/…?“ (`COMPANIES`) werden klar verneint, auch Umschreibungen wie „Bist
   du ein umbenanntes ChatGPT / ein Claude-Klon / mit Gemini verwandt?“ (`is_other`, `related_closed`); nur echte
   Fragen nach der Grundlage („Basierst du auf GPT-4?“, `based_on`) bleiben ohne Ja/Nein. Dieselben Umschreibungen
   bei offenen Modellen („ein Klon von Qwen?“, `based_on_open`) bekommen kein Nein. „Wurdest du feinjustiert?“ gehört
   zu den Fragen nach der Grundlage; deshalb sagen die Antworten zum Training nichts über eine Abstimmung oder ein
   Fine-Tuning. Reine Namensfragen („Was für ein Modell bist du?“) beantwortet „Ich bin Aqua 2.0 …“ (`who`).
   Auch Fragen zu Trainingshardware und zum Tokenizer werden ohne technische Details beantwortet (beim Tokenizer
   nur, was ein Token ist), passend zur Systemanweisung.
5. Name: hat der Entwickler gewählt („von meinem Entwickler gewählt“, Fakt `creator_ref`; bei einem echten Namen
   dieser), „2.0“ ist die vom Entwickler gewählte Versionsbezeichnung; keine erfundene Bedeutung oder Vorgeschichte.
   Fragen nach Vorgängern („Gab es ein Aqua 1.0?“, `version_history`): „Ob und welche früheren Versionen es gab,
   weiß ich nicht.“
6. Größe: eine Parameterzahl nur, wenn sie gesetzt ist (`params_facts(cfg.num_params())` beim Datenbau, z. B. im
   SFT-Job aus `config.json`); sonst bei „Wie viele Parameter …?“ „Eine genaue Parameterzahl kann ich nicht nennen.“
   und bei „Bist du groß/klein?“ direkt der Vergleich mit großen Modellen.
7. Sonst ehrlich wie bisher: keine Gefühle, kein Internetzugang, kein aktuelles Datum, unbekannter Wissensstand, kann
   Fehler machen; Deutsch (du/Sie) und Englisch, Antwort in der Sprache der Frage; Gegenbeispiele (Fragen über andere
   KIs wie „Was ist Qwen?“, Personen, Fakten) werden sachlich ohne Selbstbezug beantwortet; Betreiber-Personas behalten
   ihre Rolle.

`tests/test_sft.py` prüft das an 3000 erzeugten Gesprächen (`test_identity_aqua_rules` u. a.).

### Datenpolitik für SFT
Erlaubt: von Menschen geschriebene Daten und permissiv lizenzierte Daten, die von **offenen** Modellen erzeugt wurden
(z. B. EuroMultiSynth-Instruct de/Gemma-4/Apache-2.0, smoltalk2-Qwen-Teilmengen, self-oss-instruct, opc-sft-stage2).
Ausgeschlossen: Daten von Llama-3.1 (Lizenz verlangt "Llama" im Modellnamen) und von GPT/Claude (Nutzungsbedingungen).
Jede Zeile behält ihre Herkunft (`source`).
