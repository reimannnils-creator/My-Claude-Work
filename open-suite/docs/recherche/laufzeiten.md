# Lokale Laufzeiten für OpenHarness Desktop

**Stand:** 19.12.2026. Alles hier wurde in dieser Sitzung per HTTP-Abruf geprüft.

| Modellklasse | Laufzeit | Bezug | Plattformen (geprüft) | Integrität |
|---|---|---|---|---|
| Text, Coding, Bild-Eingabe (GGUF + mmproj), Voxtral-Audio | llama.cpp `llama-server` (OpenAI-kompatibel, mtmd) | GitHub-Release `ggml-org/llama.cpp` Tag `b13525`. Assets: `llama-b13525-bin-ubuntu-x64.tar.gz`, `-ubuntu-vulkan-x64.tar.gz`, `-win-cpu-x64.zip`, `-win-vulkan-x64.zip`, `-macos-arm64.tar.gz` (alle HTTP 302 → Asset). `macos-x64` fehlt in diesem Release | Linux x64, Windows x64, macOS arm64 | Größe und HTTPS. Die SHA-256 der Assets steht nur in der GitHub-API, und die ist hier gesperrt. Die App berechnet sie beim ersten Download und hält sie fest |
| Text ohne Bild (Alternative im Prozess) | `node-llama-cpp` 3.22.4 (npm, 25.11.2026) | npm, prebuilt `@node-llama-cpp/{linux-x64,win-x64,mac-arm64-metal}` | alle | npm-Integrität (sha512) |
| Transkription (Whisper GGML) | whisper.cpp über `@kutalia/whisper-node-addon` 1.1.0 | npm. Prebuilt in `dist/{linux-x64,win32-x64,mac-arm64,mac-x64}` (whisper 1.7.6) | alle | npm sha512 |
| Sprachausgabe (Piper) | `sherpa-onnx-node` 2.0.4 (npm, 09.12.2026), Engine VITS | Stimme im umgepackten Format: `github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/vits-piper-de_DE-thorsten-high.tar.bz2` (302). Sie enthält das Original-ONNX von rhasspy plus `tokens.txt` und `espeak-ng-data` | alle (optionalDependencies win/linux/darwin x64 und arm64) | Abgleich des ONNX mit der SHA-256 von rhasspy/piper-voices auf Hugging Face |
| Parakeet, Canary (NeMo) | sherpa-onnx (ONNX-Export nötig) | – | – | Katalog: **nicht integriert** |
| Bildgenerierung | stable-diffusion.cpp (`sd`) | Release-Tags heißen `master-<n>-<hash>` und lassen sich ohne API nicht ermitteln. Es gibt keine fertigen npm- oder PyPI-Pakete. Weg: unter Linux aus dem Quellcode bauen (cmake), auf anderen Plattformen: Download-URL in den Einstellungen hinterlegen | Linux (Quellbau) | – |
| MusicGen | transformers (Python) | – | – | Katalog: **nicht integriert** |

**Herkunftshinweis:** sherpa-onnx ist eine Laufzeitbibliothek (Apache-2.0) von k2-fsa. Die Herkunftsvorgabe in Harness.md gilt für **Modelle**. Die Bibliothek führt nur das Piper-Modell aus. Wird die Vorgabe auch auf Laufzeiten ausgedehnt, ist der Ersatz Piper selbst (`piper-tts` als PyPI-Wheel für alle Plattformen), dann allerdings mit Python-Abhängigkeit.
