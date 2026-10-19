# Villager-TTS im Browser

JavaScript-Port der Python-Engine aus `villagertts/` (ES-Module, keine Abhängigkeiten, läuft im
Browser und in Node; getestet mit Node 22): Text-Frontend, Prosodie, Silben-/Gesten-Planung und die
Quelle-Filter-Synthese (Glottis-Pulse + Formantfilter). Der Python-Code ist die Spezifikation.

## Ausprobieren

- **Eine Datei, offline:** `dist/villager-tts.html` im Browser öffnen (Doppelklick genügt).
  Ton startet erst nach einem Klick (Autoplay-Regeln).
- **Entwicklungsversion:** `index.html` lädt die Module aus `src/`; ES-Module gehen nicht über
  `file://`, also z. B. `cd web && python3 -m http.server 8000` und `http://localhost:8000/` öffnen.

Oberfläche: Text, Stimme (9 Presets), Tempo, Tonhöhe, Lautstärke, Lo-Fi, Seed, „Sprechen“,
„WAV speichern“ (16 Bit mono), Geräusch-Knöpfe (jeder Klick = nächste Variante), Spektrogramm /
Wellenform (Klick = ab dort abspielen) und die Silben-Timeline. Das Rechnen läuft in Zeitscheiben
mit Fortschrittsanzeige und lässt sich mit „Stopp“ abbrechen.

## Als Bibliothek

```js
import { VillagerTTS } from "./src/engine.js";
import { encodeWav } from "./src/wav.js";

const tts = new VillagerTTS({ voice: "villager", lang: "auto", seed: 0, speed: 1, pitch: 0, volume: 1, lofi: 0 });
const s = tts.synthesize("Hallo Reisender! [yes] Möchtest du handeln?");
// s.samples (Float32Array), s.sr, s.duration, s.timeline [[Wort, von, bis], ...], s.units
const wav = encodeWav(s.samples, s.sr);              // Uint8Array
tts.event("no", 2);                                  // wie [no 2]
await tts.synthesizeAsync(text, {}, { onProgress: (p) => {}, signal });   // gibt zwischendurch Zeit ab
```

Felder von Stimmen (`VOICES`, `makeVoice`) und Einheiten (`Unit`) heißen wie in Python
(`base_f0`, `gap_after`, …), damit sich Pläne 1:1 vergleichen lassen.

| Datei | Python-Vorbild |
|---|---|
| `src/util.js` | `util.py` (Hash), Python-Semantik: `roundHalfEven`, `pyMod`, `pySum`, seedbarer Zufall |
| `src/textproc.js`, `phonology.js`, `phones.js`, `units.js` | gleichnamige Module |
| `src/prosody.js`, `events.js`, `event_fit.js` | `prosody.py`, `events.py`, `event_fit.json` |
| `src/tracks.js`, `gestures.js` | `tracks.py`, `gestures.py` |
| `src/filters.js`, `synth.js` | `scipy.signal` (butter→SOS, sosfilt) und `synth.py` |
| `src/engine.js`, `voice.js`, `wav.js` | `engine.py`, `voice.py`, `audio_io.py` |
| `src/analysis.js` | FFT, `calibrate.ltas_bands`, `analysis.pitch_track` (Tests, Spektrogramm) |
| `src/app.js`, `index.html` | die Oberfläche |

## Bauen und Testen

```sh
node web/build.mjs                      # -> web/dist/villager-tts.html (eine Datei, kein Netzwerk)
node web/tests/run.mjs                  # alle Tests; Exit-Code 1 bei Fehlern (--unit / --golden einzeln)
node web/tests/browser.mjs --shot=/pfad/shot.png [--dev]   # Chromium-Prüfung (braucht Playwright)
```

`run.mjs` prüft gegen `tests/golden.json` (`tools/dump_golden.py`): items, units, Timeline, Steuerspuren
und Stimmen exakt, das Audio statistisch (Dauer ±0,01 s, 1/3-Oktav-Spektrum < 3 dB RMS, Median-f0 ±6 %),
dazu Unit-Tests gegen `tests/unit_ref.json` (Hash, Zahlwörter, Markup, Silben, Filterkoeffizienten,
Events, Pläne, 130 Zufallstexte). Der Browser-Check lädt die gebaute Seite, drückt „Sprechen“ und
prüft AudioBuffer, Fehlerfreiheit der Konsole, WAV-Download, Handy-Breite und Dunkelmodus.

**Wenn sich Python ändert**, die Referenzen neu erzeugen und den Port nachziehen:

```sh
python3 tools/dump_golden.py -o web/tests/golden.json
python3 web/tests/gen_unit_ref.py          # -> web/tests/unit_ref.json
node web/sync_fit.mjs                      # kopiert villagertts/event_fit.json nach src/event_fit.js
node web/build.mjs && node web/tests/run.mjs
```

`run.mjs` meldet es, wenn `src/event_fit.js` nicht mehr zu `villagertts/event_fit.json` passt.

## Bekannte Abweichungen zu Python

- **Rauschen** kommt aus einem eigenen Generator (xoshiro128\*\* + Box-Muller, Seed per `hash32(text, seed,
  Stimme, "noise", Chunk)` statt blake2b/PCG64). Alles vor dem Rendern (Plan, Units, Spuren, Timeline,
  Länge) ist bit-genau gleich, das Audio nur statistisch: Langzeitspektrum typisch 0,1–0,5 dB
  RMS-Abweichung (so viel wie zwei Python-Läufe mit anderem Rauschen untereinander).
- **Median-f0 kurzer Sätze ist instabil:** bei Golden-Fall 9 (`trader`) springt der Median je nach Rauschen
  zwischen ≈120 und ≈133 Hz – in Python selbst genauso. Der Test fällt nur dann auf „Referenz liegt in der
  Streuung der JS-Läufe“ zurück, wenn der Einzelvergleich (±6 %) scheitert und die Statistik nachweislich
  breiter streut als die Toleranz.
- `[pitch inf]`, `[yes nan]` usw.: `inf`/`nan` als Markup-Wert wird zum Standardwert (Python: `OverflowError`
  bzw. NaN-Audio).
- `Voice.load/save` (JSON-Dateien) und OGG/MP3/ffmpeg gibt es nicht; Stimmen sind Objekte (`makeVoice`).
  `calibrate`, `analysis` (außer Pitch/LTAS), `cli` sind nicht portiert.
- Lone Surrogates im Text werden beim Hashen zu U+FFFD (Python würde einen Fehler werfen).
- Python ≥ 3.12 summiert Gleitkommazahlen kompensiert (`sum`); `pySum` ahmt das nach. Mit älterem Python kann
  die Spurlänge in extrem seltenen Fällen um ein Frame abweichen.
- Ältere Browser: gebraucht werden BigInt, Generatoren und Unicode-Property-Escapes (Chrome/Edge 80+,
  Firefox 78+, Safari 14+). Das Rechnen läuft im Haupt-Thread in Zeitscheiben (kein Web Worker).
