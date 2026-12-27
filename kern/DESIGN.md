# Kern – Design und Schnittstellen

Kern ist ein komplett eigenes Sprachmodell: eigener Tokenizer, eigene Architektur, eigene
Gewichte, von Grund auf trainiert. Keine fremden Modellgewichte werden verwendet.

## Paket `kern/` (bestehende Module – nicht umbenennen)

| Modul | Inhalt |
|---|---|
| `kern/config.py` | `ModelConfig` (vocab_size, d_model, n_layers, n_heads, n_kv_heads, head_dim, ffn_dim, max_seq_len, rope_theta, norm_eps, tie_embeddings, …), `PRESETS` ("test", "d8", "d12", "d16", "d20", "d24"), `TrainConfig`. `ModelConfig.from_dict/to_dict`. |
| `kern/tokenizer.py` | `Tokenizer.load(path)`, `.encode(text) -> list[int]` (erzeugt **nie** Spezialtoken), `.decode(ids, skip_special=False)`, `.render_chat(messages, add_generation_prompt=True, with_mask=False)` (ChatML), `.eot_id`, `.im_start_id`, `.im_end_id`, `.pad_id`, `.special(name)`, `.n_regular`, `.vocab_size`, `.token_strings()` (GPT-2-Byte-Unicode-Strings, Spezialtoken am Ende), `.merge_strings()` ("a b"), `.pattern` (Regex = llama.cpp-Pre-Tokenizer **"qwen2"**), `StreamDecoder(tok).push(id) -> str`. Spezialtoken: `<|endoftext|>`, `<|im_start|>`, `<|im_end|>`, `<|pad|>`, `<|tool_call|>`, `<|/tool_call|>`, `<|tool_result|>`, `<|/tool_result|>`, `<|reserved_0..7|>` (IDs = n_regular + Index). |
| `kern/model_torch.py` | `KernModel(cfg)`; `model(tokens, caches=None, pos=0, last_only=False) -> (logits, caches)`; `model.new_cache(batch, max_len, device, dtype)`; `model.loss(inputs, targets, mask)`; `load_model(model_dir, device, dtype) -> (model, cfg)` (liest `config.json` + `params.npz` oder `kern.safetensors`); `jax_to_torch_state`, `torch_to_jax_params`. PyTorch-Namen: `embed.weight`, `layers.{i}.{attn_norm,q_norm,k_norm,mlp_norm}.weight`, `layers.{i}.{wq,wk,wv,wo,w_gate,w_up,w_down}.weight` ([out,in]), `final_norm.weight`, `lm_head.weight` (fehlt bei tie_embeddings). |
| `kern/generate.py` | `generate_stream(model, prompt_ids, max_new_tokens, temperature, top_k, top_p, min_p, repetition_penalty, stop_ids, device, amp_dtype, seed, should_stop)` → Generator neuer Token-IDs; `generate(...) -> list[int]`. |
| `kern/safetensors_io.py` | `save_safetensors(dict[str, np.ndarray], path, metadata=None, bf16=False)`, `load_safetensors(path)`. |
| `kern/data.py` | HF-Streaming (`iter_parquet_texts(repo, file, column)` mit HTTP-Range, `iter_jsonl_gz_texts`, `hf_tree`, `http_get`), Shards (`ShardWriter`, `write_manifest`), Loader (`MixtureLoader`, `RowLoader`), `pack_conversations(examples, row_len, pad_id, out_dir)` → `rows.bin`/`mask.bin`/`rows.json`. |
| `kern/model_jax.py`, `kern/train.py`, `kern/optim.py` | JAX-Training (TPU). Konfiguration aus Checkpoint > `<init_from>/config.json` > `--preset` (+ `--model-json`); AdamW-Gruppen `block`/`norm`/`embed` mit eigenen WSD-Plänen; `extra`: `embed_lr_adamw`, `norm_lr_adamw`, `freeze_backbone_steps`, `freeze_train_norms`, `ckpt_params_only`, `rewarm_steps`, `ckpt_tmp_dir`, `reset_optimizer`. |
| `kern/tpu_plan.py` | `estimate(cfg, micro_batch_seqs, ...)`, `recommend(cfg, global_batch_seqs)`, CLI `python -m kern.tpu_plan --layers 24,27,30`: Speicher je Chip und Tok/s auf TPU v5e-8 (Schätzung). |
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
`tokenizer.json` (Kern-Format). Optional `kern.safetensors` (PyTorch-Namen).

### Identität
Name: **Kern**. Komplett eigenes Modell, von Grund auf trainiert (eigener Tokenizer, eigene Architektur, eigene Gewichte;
nicht auf GPT, Llama, Qwen, Gemma, Mistral oder Claude aufgebaut). Sprachen: Deutsch und Englisch, dazu Programmierung.
Trainiert auf Kaggle (GPU/TPU). Kein Internetzugang, kein aktuelles Datum, kann Fehler machen. Entwickler: als
Platzhalter `CREATOR` konfigurierbar (Standard: "einem privaten Entwickler" / "a private developer").

### Datenpolitik für SFT
Erlaubt: von Menschen geschriebene Daten und permissiv lizenzierte Daten, die von **offenen** Modellen erzeugt wurden
(z. B. EuroMultiSynth-Instruct de/Gemma-4/Apache-2.0, smoltalk2-Qwen-Teilmengen, self-oss-instruct, opc-sft-stage2).
Ausgeschlossen: Daten von Llama-3.1 (Lizenz verlangt "Llama" im Modellnamen) und von GPT/Claude (Nutzungsbedingungen).
Jede Zeile behält ihre Herkunft (`source`).
