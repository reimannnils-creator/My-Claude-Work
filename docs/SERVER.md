# Server, Web-Oberfläche und CLI

Stimme bringt einen eigenen Server mit: eine **OpenAI-kompatible HTTP-API** (Sprachausgabe und Transkription), ein
**WebSocket** für Live-Erkennung und eine **Web-Oberfläche** (Sprechen / Zuhören). Dazu die Kommandozeile `stimme`.

Alles startet **auch ohne trainierte Gewichte**: Dann antworten die Endpunkte mit einem lesbaren `503` samt Hinweis,
und die Oberfläche erklärt den Zustand. Mit `--demo` laufen Platzhalter-Engines (Töne statt Sprache, Platzhaltertext
statt Erkennung), damit sich Oberfläche und Anbindung ohne Modelle ausprobieren lassen.

```bash
stimme serve --demo            # sofort ausprobieren: http://127.0.0.1:8000
stimme serve                   # mit echten Gewichten aus models/tts und models/stt
stimme info                    # Version, Pfade, vorhandene Gewichte, Threads, CPU-Merkmale
```

Code: `stimme/server/app.py` (Routen, Middleware), `engines.py` (Laden, Status, Demo-Engines), `audio_codec.py`
(wav/pcm/mp3/opus/flac, Dekodierung), `static/` (Oberfläche), `stimme/cli.py`.

## 1. Endpunkte

| Methode | Pfad | Zweck |
|---|---|---|
| `POST` | `/v1/audio/speech` | Text → Audio (komplett, mit `Content-Length`) |
| `POST` | `/v1/audio/speech/stream` | Text → rohes PCM16, satzweise gestreamt (niedrige Latenz) |
| `POST` | `/v1/audio/transcriptions` | Audiodatei → Text (`json`, `text`, `verbose_json`) |
| `WS` | `/v1/realtime/stt` | Live-Erkennung: PCM16 rein, `partial`/`final` raus |
| `GET` | `/v1/models` | Modelle und Fähigkeiten (OpenAI-Listenformat) |
| `GET` | `/health` | Status, Limits, Engine-Zustände (ohne Schlüssel erreichbar) |
| `GET` | `/` und `/static/*` | Web-Oberfläche (ohne Schlüssel erreichbar) |

Mit gesetztem `STIMME_API_KEY` verlangen alle `/v1/*`-Endpunkte `Authorization: Bearer <Schlüssel>`.

### 1.1 Sprachausgabe: `POST /v1/audio/speech`

JSON-Felder:

| Feld | Typ | Standard | Bedeutung |
|---|---|---|---|
| `input` | Text | – (Pflicht) | zu sprechender Text, höchstens **5000 Zeichen** |
| `voice` | Text | `thorsten` | `thorsten` (Deutsch, Standard) oder `ljspeech` (Englisch, `docs/TTS_ENGLISH.md`). **Jeder andere Wert ergibt HTTP 400** (`code: unknown_voice`; die Meldung nennt die gültigen Stimmen). Der Header `X-Voice` nennt die benutzte Stimme. Fehlen die Gewichte der englischen Stimme: HTTP 503 `tts_en_missing`, Deutsch bleibt nutzbar. |
| `response_format` | `wav` `pcm` `mp3` `opus` `flac` | `wav` | `mp3`/`opus`/`flac` kodiert ein `ffmpeg`-Subprozess, `wav`/`pcm` gehen ohne ffmpeg |
| `speed` | Zahl 0,5–2,0 | `1.0` | Sprechtempo |
| `pitch` | Zahl −12…+12 | `0` | Tonhöhe in Halbtönen (Erweiterung) |
| `sample_rate` | Ganzzahl 8000–48000 | nativ (22050) | optionale Umrechnung der Ausgabe (Erweiterung) |
| `model` | Text | – | wird ignoriert (z. B. `tts-1`) |

`opus` liefert Ogg-Opus (24 kHz), `pcm` ist 16-Bit-Little-Endian-Mono ohne Header. Antwort-Header: `X-Audio-Sample-Rate`,
`X-Audio-Duration` (s), `X-RTF` (Rechenzeit ÷ Audiodauer), `X-Voice`, `X-Request-ID`.

```bash
curl -s -X POST http://127.0.0.1:8000/v1/audio/speech \
  -H "Content-Type: application/json" \
  -d '{"input": "Guten Tag, das ist ein Test.", "voice": "thorsten", "response_format": "wav", "speed": 1.0}' \
  -o gruss.wav -D -

curl -s -X POST http://127.0.0.1:8000/v1/audio/speech -H "Content-Type: application/json" \
  -d '{"input": "Als MP3 gespeichert.", "response_format": "mp3"}' -o gruss.mp3
```

### 1.2 Streaming-Sprachausgabe: `POST /v1/audio/speech/stream`

Gleiche Felder (`response_format` ist immer `pcm`). Die Antwort ist **chunked** PCM16 (Mono, Little-Endian); jeder
Satz erscheint, sobald er fertig ist. Header: `X-Sample-Rate` (und `X-Audio-Sample-Rate`), `X-Audio-Format: pcm_s16le`.
Fehler vor dem ersten Audio (z. B. `503`, `400`) kommen als normale Statuscodes, weil der erste Satz vor dem
Senden der Header berechnet wird. Die Web-Oberfläche nutzt diesen Endpunkt und spielt über WebAudio ab.

```bash
curl -sN -X POST http://127.0.0.1:8000/v1/audio/speech/stream -H "Content-Type: application/json" \
  -d '{"input": "Erster Satz. Zweiter Satz."}' | ffplay -f s16le -ar 22050 -nodisp -autoexit -
```

### 1.3 Transkription: `POST /v1/audio/transcriptions`

`multipart/form-data` mit `file` (beliebiges Format: WAV, FLAC, OGG/Opus, MP3 über libsndfile; M4A/WebM u. a. über den
ffmpeg-Fallback) und `response_format` = `json` (Standard), `text` oder `verbose_json`. `language`, `model`, `prompt`,
`temperature` werden ignoriert (nur Deutsch). **Limits:** 50 MB und 10 Minuten (`413` bei Überschreitung).

```bash
curl -s -X POST http://127.0.0.1:8000/v1/audio/transcriptions -F file=@aufnahme.wav
# {"text": "…"}
curl -s -X POST http://127.0.0.1:8000/v1/audio/transcriptions -F file=@aufnahme.wav -F response_format=verbose_json
```

`verbose_json` enthält `duration`, `text`, `segments` (`id`, `start`, `end`, `text`) und `words` (`word`, `start`, `end`,
`probability`) mit Wort-Zeitstempeln. Header: `X-Audio-Duration`, `X-RTF`.

### 1.4 Live-Erkennung: `WS /v1/realtime/stt`

* **Rein (binär):** PCM16, Mono, Little-Endian, standardmäßig 16 kHz, beliebig große Frames (die Oberfläche sendet 100 ms).
  Optional als **erste Textnachricht** `{"sample_rate": 48000}` (8000–96000; der Server rechnet auf 16 kHz um).
  `{"type": "end"}` beendet die Sitzung sauber.
* **Raus (Text, JSON):**
  `{"type": "ready", "sample_rate": 16000}` sobald die Erkennung bereit ist (Laden kann dauern),
  `{"type": "partial", "text", "start", "end"}` Zwischenergebnis des laufenden Satzes (ändert sich),
  `{"type": "final", "text", "start", "end", "words": [...]}` abgeschlossener Satz (Zeiten in Sekunden seit Sitzungsbeginn),
  `{"type": "error", "code", "message"}` (danach schließt der Server).
* **Schließen:** `1000` normal, `1011` Serverfehler/Gewichte fehlen, bei falschem Schlüssel wird schon der Handshake mit HTTP 403 abgelehnt (intern Code `4401`).
  Höchstdauer einer Sitzung 30 Minuten (`STIMME_MAX_STREAM_SECONDS`).
* **Schlüssel im Browser:** Browser können beim WebSocket keinen `Authorization`-Header setzen; deshalb wird zusätzlich das
  Subprotokoll `bearer.<Schlüssel>` akzeptiert (die Oberfläche bietet `["stimme.v1", "bearer.<Schlüssel>"]` an).

```python
import json, wave
from websockets.sync.client import connect

with wave.open("aufnahme16k.wav") as w:            # 16 kHz, Mono, 16 Bit
    pcm = w.readframes(w.getnframes())
with connect("ws://127.0.0.1:8000/v1/realtime/stt") as ws:
    print(ws.recv())                               # {"type": "ready", ...}
    for i in range(0, len(pcm), 3200):             # 100-ms-Frames
        ws.send(pcm[i:i + 3200])
    ws.send(json.dumps({"type": "end"}))
    try:
        while True:
            print(ws.recv())                       # partial / final …
    except Exception:
        pass                                       # Server schliesst mit 1000
```

### 1.5 Status: `GET /health` und `GET /v1/models`

`/health` liefert immer `200` (Liveness) mit `ready` (beide Engines nutzbar), `demo`, `auth_required`, `ffmpeg`,
`formats`, `limits` und je Engine (`tts`, `stt`) einen `state`:

| `state` | Bedeutung |
|---|---|
| `loaded` | geladen und einsatzbereit |
| `available` | Gewichte liegen da, werden beim ersten Gebrauch geladen |
| `demo` | Demo-Engine (Platzhalter) |
| `missing` | keine Gewichte gefunden (Meldung und Hinweis stehen dabei) |
| `error` | Laden fehlgeschlagen (Details im Server-Log; nach 30 s oder Dateiänderung neuer Versuch) |

Neue Gewichte werden **ohne Neustart** erkannt: Ändert sich der Inhalt von `models/<tts|stt>`, versucht der nächste
Aufruf das Laden erneut.

### 1.6 Fehler

Alle Fehler haben das OpenAI-Format mit deutscher Meldung – nie einen Stacktrace (Details stehen im Server-Log, mit
`X-Request-ID` zuordenbar):

```json
{"error": {"message": "Der Text ist zu lang (5001 Zeichen). Erlaubt sind höchstens 5000 Zeichen.",
           "type": "invalid_request_error", "param": "input", "code": "input_too_long"}}
```

| Status | Wann |
|---|---|
| `400` | ungültige Eingabe (leerer Text, falsches Format, Tempo außerhalb 0,5–2,0, kaputte Audiodatei …) |
| `401` | API-Schlüssel fehlt/falsch (`WWW-Authenticate: Bearer`) |
| `413` | Anfrage > 64 KB (JSON) bzw. Upload > 50 MB bzw. Audio > 10 Minuten |
| `429` | zu viele wartende Rechenanfragen (`Retry-After`) |
| `500` | interner Fehler (generische Meldung) |
| `503` | Gewichte fehlen (`code`: `tts_missing`/`stt_missing`, mit `hint`), Laden fehlgeschlagen (`*_error`), ffmpeg fehlt für mp3/opus/flac |

Die Anfrage wird zuerst geprüft (`400`), danach die Engine (`503`): Ein kaputter Aufruf bleibt also auch ohne Gewichte ein `400`.

## 2. OpenAI-SDK

Die Endpunkte folgen dem Anfrageformat der OpenAI-API; es genügt, `base_url` zu ändern. Als `api_key` ist ein beliebiger
Text nötig (oder der Wert von `STIMME_API_KEY`).

```python
from openai import OpenAI

client = OpenAI(base_url="http://127.0.0.1:8000/v1", api_key="egal")

with client.audio.speech.with_streaming_response.create(
        model="stimme-tts", voice="thorsten", input="Hallo aus dem eigenen Modell.", response_format="wav") as r:
    r.stream_to_file("hallo.wav")

with open("hallo.wav", "rb") as f:
    print(client.audio.transcriptions.create(model="stimme-stt", file=f).text)
```

```js
import OpenAI from "openai";
const client = new OpenAI({ baseURL: "http://127.0.0.1:8000/v1", apiKey: "egal" });
const res = await client.audio.speech.create({ model: "stimme-tts", voice: "thorsten", input: "Hallo!", response_format: "wav" });
```

> Hinweis: Das `openai`-Paket ist in der Projektumgebung nicht installiert; die Beispiele wurden daher nicht mit dem SDK
> selbst ausgeführt. Geprüft sind dieselben Anfragen mit `curl`/`httpx` (Abschnitt 1). Ohne `response_format` liefert
> Stimme `wav` (OpenAI: `mp3`).

## 3. Web-Oberfläche

`http://127.0.0.1:8000/` – komplett offline (keine CDNs, keine externen Schriften), Hell-/Dunkelmodus folgt dem System
(Knopf oben rechts: automatisch / hell / dunkel), bedienbar per Tastatur und Screenreader (Tabs, Live-Regionen,
Sprunglink, sichtbarer Fokus), auf dem Handy nutzbar. Die Adresse `/#zuhoeren` öffnet direkt den zweiten Reiter.

**Statusleiste:** zwei Marken (Sprachausgabe, Spracherkennung) mit Zustand *Bereit*, *Demo*, *Gewichte fehlen*, *Fehler*.
Fehlen Gewichte, erklärt ein gelber Kasten, was zu tun ist; ein Demo-Banner weist auf Platzhalter hin.

**Sprechen:** Text eingeben (bis 5000 Zeichen) oder ein Beispiel wählen, Geschwindigkeit (0,5–2×) und Tonhöhe
(±6 Halbtöne; Doppelklick auf den Regler setzt zurück) einstellen, **Sprechen** (oder Strg+Eingabe). Die Wiedergabe beginnt
nach dem ersten Satz (WebAudio, Streaming). Angezeigt werden Dauer, **Echtzeitfaktor** (Rechenzeit ÷ Audiodauer) und
**Latenz** bis zum ersten Ton, Wellenform und Spektrogramm mit Abspielposition. **Stopp** bricht Anfrage und Wiedergabe ab,
**Erneut** spielt das Ergebnis noch einmal, **WAV speichern** lädt es herunter. Der Text bleibt beim Neuladen erhalten.

**Zuhören:** Der runde Knopf startet das Mikrofon (der Browser fragt nach der Erlaubnis). Ein AudioWorklet bringt das Signal
auf 16 kHz Mono PCM16 und sendet es per WebSocket; die Pegelanzeige zeigt die Lautstärke. Der laufende Satz erscheint
**grau** (Teiltext), abgeschlossene Sätze in Schwarz. *Zeitstempel anzeigen* blendet Satz- und Wortzeiten ein;
**Kopieren** und **Löschen** wirken auf das gesamte Transkript. Eine **Audiodatei** lässt sich per Drag & Drop (oder Auswahl)
transkribieren; das Ergebnis erscheint im selben Transkript. Fehlerfälle sind benannt: Mikrofon verweigert/nicht gefunden/
belegt, Server getrennt (mit „Erneut verbinden“), API-Schlüssel nötig (Eingabefenster), Gewichte fehlen.

Das Mikrofon funktioniert nur auf **localhost oder über HTTPS** (Browser-Regel).

## 4. Kommandozeile

```text
stimme tts "Text" -o out.wav [--speed 1.0] [--pitch 0] [--vocoder neural|griffinlim] [--format wav|pcm|mp3|opus|flac]
stimme tts --file text.txt -o out.mp3          # Text aus Datei;  "-" liest die Standardeingabe;  -o - schreibt nach stdout
stimme stt datei.wav [weitere …] [--json] [--timestamps] [--no-lm]
stimme serve [--host 127.0.0.1] [--port 8000] [--demo] [--preload] [--cors URSPRUNG] [--threads N] [--no-lm]
stimme info [--json]
```

`--demo` gibt es auch bei `tts`/`stt` (Platzhalter-Engines). `--model-dir` zeigt auf ein anderes Modellverzeichnis.
`--debug` (vor oder hinter dem Befehl) zeigt bei Fehlern den Stacktrace; sonst erscheint nur eine lesbare Meldung.

| Exit-Code | Bedeutung |
|---|---|
| 0 | alles gut |
| 1 | Laufzeitfehler (Synthese/Erkennung fehlgeschlagen, ffmpeg fehlt, Port belegt …) |
| 2 | falsche Bedienung (fehlende/ungültige Argumente) |
| 3 | Gewichte fehlen (mit Hinweis und der Originalmeldung der Engine) |
| 4 | Eingabedatei fehlt oder ist kein lesbares Audio |
| 130 | mit Strg+C abgebrochen |

## 5. Konfiguration (Umgebungsvariablen)

| Variable | Wirkung |
|---|---|
| `STIMME_API_KEY` | Bearer-Schlüssel für `/v1/*` (leer = keine Authentifizierung) |
| `STIMME_CORS_ORIGINS` | kommagetrennte erlaubte Ursprünge für Browser anderer Herkunft (`*` = alle); Standard **aus** (auch `--cors`) |
| `STIMME_MODELS` | Verzeichnis mit `tts/` und `stt/` (Standard `models/` im Repository) |
| `STIMME_DATA` | Daten-/Laufverzeichnis (Standard `/home/user/stimme-data`) |
| `STIMME_THREADS` | Rechenthreads für torch/BLAS (Standard: torch-Vorgabe); `stimme serve --threads N` setzt sie ebenfalls |
| `STIMME_DEMO` | `1` = Demo-Engines (wie `--demo`) |
| `STIMME_DEMO_DELAY` | Sekunden Verzögerung je Satz im Demo-Synthesizer (um Streaming sichtbar zu machen) |
| `STIMME_MAX_UPLOAD_MB` | Upload-Limit für Transkription (Standard 50) |
| `STIMME_MAX_AUDIO_SECONDS` | Längenlimit je Audiodatei (Standard 600) |
| `STIMME_MAX_STREAM_SECONDS` | Höchstdauer einer WebSocket-Sitzung (Standard 1800) |
| `STIMME_MAX_PENDING` | gleichzeitig wartende Rechenanfragen, danach `429` (Standard 16) |
| `STIMME_UI_TESTS` | `1` nimmt die Browser-Tests in den normalen `pytest`-Lauf auf |

## 6. Verhalten und Deployment

* **Inferenz-Serialisierung:** Torch-Inferenz läuft nie ungeschützt parallel: ein globaler Lock serialisiert Synthese und
  Erkennung. Der echte `Recognizer` sperrt seinen Modell-Forward selbst (feiner, mehrere Live-Sitzungen verzahnen sich)
  und wird deshalb nicht zusätzlich global gesperrt. Mehr als `STIMME_MAX_PENDING` wartende Anfragen werden mit `429` abgewiesen.
* **Ein Prozess:** Modelle liegen im Speicher; `--workers > 1` würde sie vervielfachen. Für mehr Durchsatz lieber
  `STIMME_THREADS` anpassen. Auf einem geteilten Rechner (4 Kerne) sinnvoll klein halten.
* **Netzwerk:** Standard ist `127.0.0.1`. Für das LAN `--host 0.0.0.0` **und** `STIMME_API_KEY` setzen; der Server warnt sonst.
  Es gibt kein TLS im Server – davor einen Reverse-Proxy setzen (nötig auch für das Mikrofon auf anderen Rechnern).
* **Reverse-Proxy (nginx):**

  ```nginx
  location / {
      proxy_pass http://127.0.0.1:8000;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;       # WebSocket
      proxy_set_header Connection "upgrade";
      proxy_buffering off;                           # Streaming-Sprachausgabe
      proxy_read_timeout 3600s;
      client_max_body_size 55m;                      # Uploads bis 50 MB
  }
  ```

  Die Oberfläche verwendet nur relative URLs und läuft deshalb auch unter einem Unterpfad.
* **systemd (Beispiel):** `ExecStart=/pfad/zur/venv/bin/stimme serve --host 127.0.0.1 --port 8000 --preload`,
  `Environment=STIMME_THREADS=2`, `Environment=STIMME_API_KEY=…` (besser über `EnvironmentFile=`).
* **Protokollierung:** je Anfrage eine Zeile (`Methode Pfad -> Status (Dauer, Größe) [Request-ID]`), Texte und Audio werden
  nicht protokolliert. Sicherheits-Header (`nosniff`, `X-Frame-Options`, Content-Security-Policy für die Oberfläche).
* **ffmpeg** wird nur für mp3/opus/flac (Ausgabe) und als Dekodier-Fallback (M4A/WebM …) gebraucht, nie für wav/pcm.
  Der Fallback bekommt nur erkannte Mediencontainer, keine Playlists oder Textdateien.

## 7. Tests

```bash
pytest tests/test_server.py tests/test_cli.py      # schnell, mit Fake-Engines; ca. 45 s
pytest -m ui                                       # Browser-Ende-zu-Ende (Playwright + vorinstalliertes Chromium); ca. 2 Minuten
```

Die UI-Tests starten `stimme serve --demo` (und Varianten ohne Gewichte bzw. mit Schlüssel), steuern Headless-Chromium mit
Fake-Mikrofon (`--use-file-for-fake-audio-capture`) und legen Screenshots (hell/dunkel, Desktop/Handy) nach
`$STIMME_DATA/preview/ui/` ab. Chromium wird nicht heruntergeladen, sondern aus `PLAYWRIGHT_BROWSERS_PATH` benutzt.

## 8. Bekannte Grenzen

* Stimmen: `thorsten` (Deutsch) und `ljspeech` (Englisch); `/v1/models` listet sie in `voices` (Zustand je Stimme in `voice_info`), `/health` in `voices`. Unbekannte Stimmen: HTTP 400.
* Die Demo-Engines erzeugen Platzhalter – sie belegen nur den Datenfluss, nicht die Qualität.
* Der Tonhöhenregler wirkt nur, soweit das Akustikmodell `pitch_shift` unterstützt (die Oberfläche deaktiviert ihn sonst).
* Abtastraten der WebSocket-Eingabe außerhalb 8–96 kHz werden abgelehnt; mehrkanalige Eingabe wird nicht unterstützt (Mono).
* `srt`/`vtt`/`diarized_json` als Transkriptionsformat gibt es nicht.
