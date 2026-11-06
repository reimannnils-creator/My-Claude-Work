# Lotse – KI-App für iPad und iPhone

Lotse verbindet drei Arten von KI in einer App:

- **Apple Intelligence** – Apples Sprachmodell auf dem Gerät (privat, kostenlos)
- **Lokale Modelle** – GGUF-Modelle herunterladen und offline nutzen (eigene Swift-/Metal-Engine)
- **Eigene Schlüssel (BYOK)** – OpenAI, Anthropic, Google Gemini, xAI, Mistral, OpenRouter, Groq, DeepSeek, Ollama, LM Studio, eigene Server

Dazu: Bilder erzeugen (Image Playground auf dem Gerät oder Cloud-Bildmodelle), Erinnerung, Skills, KI-Ketten, Uploads (Fotos, Kamera, PDFs, Textdateien, Drag & Drop auf dem iPad), Diktat und Vorlesen, Verlauf mit Suche, private Chats und Face-ID-Sperre.

## Installation auf dem iPad (Swift Playgrounds)

1. `Lotse.zip` in der App **Dateien** öffnen – es entsteht der Ordner `Lotse.swiftpm`.
2. `Lotse.swiftpm` antippen → öffnet sich in **Swift Playgrounds**.
3. Oben auf **▶︎ Ausführen** tippen.

Voraussetzungen: iPadOS 26 oder neuer, Swift Playgrounds 4.6 oder neuer. Für Apple Intelligence und Image Playground muss Apple Intelligence in den Einstellungen aktiviert sein.

## Erste Schritte

Beim ersten Start führt eine kurze Einführung mit Grafiken durch Lotse (wischen oder „Weiter“, jederzeit „Überspringen“). Danach direkt in den Chat – mit Apple Intelligence, wenn verfügbar. Erneut ansehen: Einstellungen → Erweitert → Über Lotse → Einführung ansehen.

- **Modell wählen**: im Eingabefeld auf den Modellnamen tippen. „Alle Modelle …“ zeigt alles.
- **Lokales Modell laden**: Seitenleiste → Lokale Modelle → „Qwen3 1.7B“ (Empfohlen) → Laden.
- **API-Schlüssel**: Einstellungen → Anbieter & Schlüssel → +.
- **Bild erzeugen**: einfach im Chat darum bitten, oder `+` → Bild erzeugen.
- **Denken**: `+` → Denken (Kurz / Mittel / Gründlich) – erscheint dann als Chip im Eingabefeld.
- **Skills / Ketten / Bilder / Erinnerung**: Seitenleiste → Bibliothek (vier Kacheln oben). Im Eingabefeld `/` tippen.
- **Merken**: „Merk dir, dass …“ – verwalten unter Erinnerung.
- **Ollama / LM Studio im WLAN**: Anbieter hinzufügen, Adresse z. B. `http://192.168.0.10:11434/v1`. Unverschlüsseltes http ist nur für Heimnetz-Adressen freigegeben.

## Design

Warmes Papierweiß, Navy (#1F3A6B) nur für die Hauptaktion, Liquid Glass nur auf der Bedienebene (Eingabefeld, Werkzeugleisten, Blätter). Schrift: SF Pro, New York nur für Begrüßung und große Titel. Antworten blenden beim Schreiben weich ein; Denken und Werkzeuge erscheinen als ruhige, benannte Zeilen.

**Die Qualle** ist das Maskottchen und steht für die KI. Sie ist gezeichnet (keine Bilddatei) und zeigt den Zustand: schwebt ruhig (bereit), pulsiert schneller (denkt nach), schreibt mit, freut sich (Bild fertig), ist traurig (Fehler), schläft (leere Listen, Sperre). Bei „Bewegung reduzieren“ steht sie still. Übersicht: Einstellungen → Erweitert → Über Lotse → Die Qualle.

Das App-Symbol entsteht reproduzierbar mit `dev/icon/make_icon.py` (gleiche Geometrie wie die Qualle in der App).

## Aufbau des Quellcodes

| Ordner | Inhalt |
|:--|:--|
| `App/` | Einstieg, Grundlayout (iPad-Seitenleiste, iPhone-Schublade), Sperre |
| `Core/` | Datenmodelle, Speicher, Chat-Logik (Agent-Schleife), Werkzeuge, Ketten, Prompts, Skills |
| `Providers/` | Anbieter: OpenAI-kompatibel, Anthropic, Gemini, Apple, lokal, Bildgeneratoren |
| `Engine/` | Eigene KI-Engine: GGUF-Leser, Tokenizer, Quantisierungen, CPU- und Metal-Backend |
| `Views/` | Alle Bildschirme |
| `Design/` | Farben, Schrift, Bewegung, Bausteine |
| `Resources/` | App-Symbol, Akzentfarbe, Info.plist-Ergänzung (Heimnetz) |

## Hinweise

- Die lokale Engine unterstützt Llama, Qwen 2/3, Gemma 3 und SmolLM 2/3 mit den Quantisierungen Q2_K–Q8_0, IQ4_NL/IQ4_XS, F16, BF16.
- Cloud-APIs (Stand November 2026): Claude nutzt „adaptives Denken“, Gemini 3/4 `thinkingLevel`, OpenAI `reasoning_effort`. Lehnt ein Anbieter einen Parameter ab, sendet Lotse automatisch eine kompatiblere Anfrage. Bildmodelle: gpt-image-2, Gemini 3.1 Flash Image, Grok Imagine – mit Ausweich-Modellen.
- Kosten für Cloud-Modelle entstehen direkt bei deinem Anbieter. Schlüssel liegen nur im Schlüsselbund des Geräts.
- Diagnose (Einstellungen → Erweitert → Diagnose) testet die Metal-Shader und misst die Geschwindigkeit lokaler Modelle.
