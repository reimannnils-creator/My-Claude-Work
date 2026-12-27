# OpenHarness

Eigenständiges Flaggschiff vom gleichen Entwickler. Langfristiges Ziel ist eine lokal laufende Agentenumgebung mit den für das Projekt wichtigen Fähigkeiten von Codex und Claude Code. Der genaue Funktionsvergleich steht aus.

## Drei Wege zum Modell

1. Lokal mit geeigneter Hardware und geladenen Modellen, beispielsweise über Ollama, LM Studio oder llama.cpp. Offlinebetrieb setzt lokale Werkzeuge und Daten voraus.
2. BYOK mit eigenem Schlüssel, direkter Abrechnung beim Anbieter und ohne Open-Aufschlag.
3. Optionales OpenCredits-Guthaben direkt in Harness, etwa für Claude, sofern vertraglich möglich.

Bei externen Modellen verlassen die übermittelten Daten das Gerät. Vor dem Aufruf sollen Anbieter, Kosten und übertragener Kontext erkennbar sein.

## Gewählte direkte KI-APIs

| Anbieter | Einsatz |
|---|---|
| OpenAI | GPT für Text und Coding, GPT Image 2.6 Sunburst und Flare für Bilder, GPT-Live 1.2 sowie GPT-Live Transcribe. [API-Preise](https://platform.openai.com/docs/pricing) |
| Anthropic | Claude Haiku, Sonnet, Opus und Fable für Text, Coding und Agenten. [Modellkatalog](https://platform.claude.com/docs/en/about-claude/models/overview) |
| Google | Gemini für Text, Bilderkennung und agentische Videoanalyse. Nano Banana für Bilder, Gemini Omni für Videos, Lyria für Musik sowie Gemini TTS und Transcribe für Sprache. [API-Preise](https://ai.google.dev/gemini-api/docs/pricing) |
| Scaleway | Verwaltete API für ausgewählte Modelle mit offenen Gewichten, zum Beispiel GPT-OSS, Gemma, Llama und Mistral. [Modellkatalog](https://www.scaleway.com/en/docs/generative-apis/reference-content/supported-models/) |
| ElevenLabs | Stimmen, Transkription und Musik für OpenSounds und OpenHarness. Vorgesehen sind Eleven v4, Eleven v4 Turbo, Scribe v2 und Music v2.5. [Modellkatalog](https://elevenlabs.io/docs/overview/models) |

Die Modellauswahl folgt der Vorgabe zur Herkunft. xAI und Modelle von Anbietern aus China sind ausgeschlossen. Scaleway wird über eine Auswahlliste eingebunden.

## OpenSkills und Dive

OpenSkills ist als Skill-Katalog mit Import in OpenHarness vorgesehen. Dive (früher OpenDive) ist der Live-Assistent für eine vom Nutzer freigegebene Desktop-Sitzung. Eine Verbindung zu den Modellen und den freigegebenen Werkzeugen von OpenHarness ist Teil der Planung. Beide Produkte sind in [Produkte.md](Produkte.md) beschrieben.

## Wunschliste für den späteren Vergleich

- Modelle während einer Sitzung wechseln, unterschiedliche Modelle je Agent.
- Planen, Ausführen, parallele Unteragenten, Hintergrundaufgaben und Zeitpläne.
- Projektkontext, lokaler Verlauf, Gedächtnis, Skills und MCP.
- Editor, Terminal, Dateizugriff, Browser- und Desktopsteuerung.
- Git, Branches, Worktrees, Diffs, Reviews, Checkpoints, Wiederherstellung und Vorschau.
- Berechtigungen je Werkzeug, isolierte Ausführung und sichere Schlüsselablage.
- Übersicht über Tokens, Kontext und Kosten.
- Bild-, Ton- und Videoanalyse je nach Modell. Für Video sind Szenensuche und Zeitstempel interessant.
- Die Suite als Werkzeuge ansprechen, zum Beispiel Tabellen auswerten und daraus Folien erzeugen.

## Noch offen

Welche Funktionen sind zum Start nötig? Welche erfordern Desktopzugriff? Wie weit reichen mobile und Webversionen? Grundlegendes MCP kostenlos anzubieten und kuratierte Integrationen, Skills und Workflows mit OpenPro zu bündeln ist ein Vorschlag.

Frühere Slogan-Idee für Harness: *Any model. Full control. Your machine.*
