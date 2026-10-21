# My-Claude-Work

## Stimme

Speech synthesis (TTS) and recognition (STT), **trained entirely from scratch** (no pretrained third-party models). See
`CLAUDE.md` and `docs/ARCHITEKTUR.md` for the rules and interfaces, `docs/PROJEKTSTAND.md` for the current state.

* **TTS voices**
  * `thorsten` (German, male, default): `Synthesizer.load()`, `stimme tts "Guten Morgen"`.
  * `ljspeech` (**English**, female, LJSpeech): `Synthesizer.load(lang="en")`, `stimme tts "Good morning" --lang en`,
    server field `"voice": "ljspeech"`, web UI voice selector. Character-level input, no pronunciation dictionary.
    Details, numbers and limits: [`docs/TTS_ENGLISH.md`](docs/TTS_ENGLISH.md).
* **STT**: German Conformer-CTC with n-gram LM (`docs/STT_*.md`).
* **Server / UI**: `stimme serve` (OpenAI-compatible `/v1/audio/speech`, `/v1/audio/transcriptions`, `/v1/models`, web UI at `/`), see `docs/SERVER.md`.
