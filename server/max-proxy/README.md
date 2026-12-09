# better/vok Max-Server

Gibt Max-Abonnenten Claude, ChatGPT und ElevenLabs (Stimme + Spracherkennung) ohne eigenen Schlüssel.
Die Schlüssel liegen NUR hier auf dem Server, nie in der App.

## So funktioniert es
1. App schickt die signierte StoreKit-Transaktion ihres Max-Abos (`Authorization: Bearer <JWS>`).
2. Server prüft Apples Signatur (Kette bis Apple Root CA G3, fest eingebaut), Bundle `com.nilsreimann.bettervok`, Produkt `…max.*`, Ablaufdatum, nicht widerrufen.
3. Server zählt das Monats-Guthaben je Abo (Chat-Token, Sprach-Zeichen, Sekunden Spracherkennung) und reicht die Anfrage mit DEINEM Schlüssel weiter.

| Weg | Zweck |
|---|---|
| `POST /v1/messages` | Claude (Format wie Anthropic, auch Stream) |
| `POST /v1/chat/completions` | ChatGPT (Format wie OpenAI, auch Stream) |
| `POST /v1/tts` | ElevenLabs Text → MP3 (`{"text","voice?","lang?"}`) |
| `POST /v1/stt?lang=de-DE` | ElevenLabs Scribe, Body = Audio-Datei |
| `GET /v1/voices` | freigegebene Stimmen |
| `GET /v1/usage` | Verbrauch + Grenzen des Monats |

## Einrichten (ca. 20 Minuten)
**Cloudflare Workers (empfohlen, kostenloser Start):**
1. `npm i -g wrangler`, `wrangler login`
2. `wrangler kv namespace create USAGE` → die ausgegebene ID in `wrangler.toml` bei `id` eintragen
3. `wrangler secret put ANTHROPIC_API_KEY`, ebenso `OPENAI_API_KEY`, `ELEVENLABS_API_KEY` (du tippst deine eigenen Schlüssel ein)
4. Stimmen eintragen: `wrangler secret put ELEVEN_VOICES` mit z. B. `[{"id":"<ElevenLabs-Stimmen-ID>","name":"Anna"}]`
5. `wrangler deploy` → Adresse `https://bettervok-max.<name>.workers.dev`
6. In `BetterVok/project.yml` bei `BV_MAX_CLOUD_URL` diese Adresse eintragen, neu bauen.

**Eigener Rechner:** `node server.mjs` (Node 20+) mit denselben Variablen als Umgebung, HTTPS-Proxy davor.

## Einstellungen (Umgebungsvariablen, alle optional)
`LIMIT_CHAT_TOKENS` 1500000 · `LIMIT_TTS_CHARS` 150000 · `LIMIT_STT_SECONDS` 3600 · `CLAUDE_MODEL` · `GPT_MODEL` · `ELEVEN_TTS_MODEL` · `ELEVEN_STT_MODEL` · `ALLOW_SANDBOX` (1 = TestFlight/Sandbox-Käufe erlaubt; im Live-Betrieb 0) · `RATE_PER_MINUTE` 90.
Modellnamen sind Voreinstellungen von mir: prüfe, was dein Konto bei den Anbietern wirklich freigeschaltet hat.

## Kosten im Blick behalten
Die Grenzen sind deine Kostenbremse: bei Max-Preis X muss (Chat + Sprache + Erkennung) bei voller Ausnutzung darunter liegen. Rechne mit den aktuellen Preisen deiner Anbieter nach und passe die Grenzen an.

## Test
`node test/run.mjs` (46 Prüfungen: Signatur mit eigener openssl-Kette inkl. Apple-Kennungen, Fälschung, falsche Wurzel, Abo/Ablauf/Widerruf, Chat + Stream + Token-Zählung, Stimme, Spracherkennung, Grenzen, Monatswechsel, Tempo-Bremse, getrennte Abos). Die Anbieter werden gespielt; es fließt kein Geld und kein Schlüssel.
**Nicht getestet:** echte Apple-Signatur (nur mit echtem Kauf möglich), echte Anbieter-Antworten.
