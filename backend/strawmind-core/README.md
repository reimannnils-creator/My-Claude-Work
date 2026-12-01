# StrawMind Core – Backend (Kopie)

Läuft als Base44-App **StrawMind Core** (`6b0efd9faf93924559f7a383`):
https://straw-mind-core-59f7a383.base44.app

Diese Kopie dient als Sicherung und zum Nachlesen. Geändert und veröffentlicht wird in Base44.

| Pfad | Inhalt |
|---|---|
| `src/lib/server/api.server.js` | alle App-Endpunkte unter `/api/v1/<aktion>` (Chat, Agent, Studio, Apps, Konto, Abo) |
| `src/lib/server/agent.server.js` | Agenten-Engine: Schritte, Werkzeuge, Dateien, Rückfragen, Schlafen, Zusammenfassen |
| `src/lib/server/tools.server.js` | Werkzeuge (Web, Dateien, Bilder, Präsentationen, Apps, Code …) |
| `src/lib/server/chat.server.js` | Chat mit Streaming (SSE), Modi, Gedächtnis |
| `src/lib/server/prompts.server.js` | alle System-Prompts (im Admin-Bereich überschreibbar) |
| `src/lib/server/plans.server.js` | Pläne, Limits, Verbrauch |
| `src/lib/server/storekit.server.js` | App-Store-Belege prüfen (JWS, Apple-Zertifikatskette) |
| `src/lib/server/cron.server.js` | Wartung, lebende Dokumente, Agenten-Takt, Systemtest |
| `src/lib/server/admin.server.js` | Admin-Aktionen unter `/api/v1/admin/<aktion>` |
| `src/lib/server/public.server.js` | öffentliche Seiten: Umfragen, QR-Links, Apps, Dokumente, Pläne |
| `src/lib/server/apitest.server.js` | Selbsttest der API (42 Prüfungen, räumt auf) |
| `src/routes/` | Routen-Hüllen und Webseiten (Impressum, Datenschutz, Umfrage, Einladung, Web-Login-Rückweg) |
| `base44/entities/` | Datenmodelle (31 Entities, Zugriff nur für Besitzer) |
| `base44/workflows/` | Hintergrundjobs: AgentArbeitet, AgentWartet, Stündlich, Wartung, Systemtest |
| `gen/entities.py` | Generator für die Entity-Dateien |

Kein API-Schlüssel im Code: Die KI läuft über das Base44-AI-Gateway der App.
