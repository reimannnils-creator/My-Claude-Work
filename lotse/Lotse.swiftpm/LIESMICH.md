# Lotse – KI-App für iPad und iPhone

Lotse verbindet drei Arten von KI in einer App:

- **Apple Intelligence** – Apples Sprachmodell auf dem Gerät (privat, kostenlos)
- **Lokale Modelle** – GGUF-Modelle herunterladen und offline nutzen (eigene Swift-/Metal-Engine)
- **Eigene Schlüssel (BYOK)** – OpenAI, Anthropic, Google Gemini, xAI, Mistral, OpenRouter, Groq, DeepSeek, Ollama, LM Studio, eigene Server

Dazu: Bilder erzeugen (Image Playground auf dem Gerät oder Cloud-Bildmodelle), Erinnerung, Skills, KI-Ketten, Uploads (Fotos, Kamera, PDFs, Textdateien), Diktat und Vorlesen, Verlauf mit Suche, private Chats und Face-ID-Sperre.

## Installation auf dem iPad (Swift Playgrounds)

1. `Lotse.zip` in der App **Dateien** öffnen – es entsteht der Ordner `Lotse.swiftpm`.
2. `Lotse.swiftpm` antippen → öffnet sich in **Swift Playgrounds**.
3. Oben auf **▶︎ Ausführen** tippen.

Voraussetzungen: iPadOS 26, Swift Playgrounds 4.6 oder neuer. Für Apple Intelligence und Image Playground muss Apple Intelligence in den Einstellungen aktiviert sein.

## Erste Schritte

- **Modell wählen**: Titel oben antippen → Modell wechseln. „Alle Modelle …“ zeigt alles.
- **Lokales Modell laden**: Seitenleiste → Modelle → „Qwen3 1.7B“ (Tipp) laden.
- **API-Schlüssel**: Einstellungen → Anbieter & API-Schlüssel → +.
- **Bild erzeugen**: einfach im Chat darum bitten, oder `+` → Bild erzeugen.
- **Skills / Ketten**: im Eingabefeld `/` tippen.
- **Merken**: „Merk dir, dass …“ – verwalten unter Erinnerung.

## Aufbau des Quellcodes

| Ordner | Inhalt |
|:--|:--|
| `App/` | Einstieg, Grundlayout (iPad-Seitenleiste, iPhone-Schublade), Sperre |
| `Core/` | Datenmodelle, Speicher, Chat-Logik (Agent-Schleife), Werkzeuge, Ketten, Prompts, Skills |
| `Providers/` | Anbieter: OpenAI-kompatibel, Anthropic, Gemini, Apple, lokal, Bildgeneratoren |
| `Engine/` | Eigene KI-Engine: GGUF-Leser, Tokenizer, Quantisierungen, CPU- und Metal-Backend |
| `Views/` | Alle Bildschirme |
| `Design/` | Farben, Schrift, Bausteine |

## Hinweise

- Die lokale Engine unterstützt die Architekturen Llama, Qwen 2/3, Gemma 3 und SmolLM 2/3 mit den Quantisierungen Q2_K–Q8_0, IQ4_NL/IQ4_XS, F16, BF16.
- Kosten für Cloud-Modelle entstehen direkt bei deinem Anbieter. Schlüssel liegen nur im Schlüsselbund des Geräts.
- Diagnose (Einstellungen → Diagnose) testet die Metal-Shader und misst die Geschwindigkeit lokaler Modelle.
