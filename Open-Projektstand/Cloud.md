# OpenCloud und OpenCredits

Für OpenCloud ist **Cloudflare R2 mit EU-Jurisdiktion** als privater Dateispeicher gewählt. Supabase ist ein Kandidat für Anmeldung und Metadaten. Die Apps sollen lokal nutzbar bleiben und Cloud-Synchronisierung optional anbieten.

Für OpenCredits sind fünf direkte KI-APIs gewählt: **OpenAI, Anthropic, Google, Scaleway und ElevenLabs**. Die Auswahl steht in [Harness.md](Harness.md). Die Speichertarife und der Credit-Kurs stehen in [Finanzierung.md](Finanzierung.md).

Die Infrastruktur ist verwaltet. Zugriffsregeln, Datenschutz, Kostenkontrolle und Anwendungssicherheit bleiben Aufgaben des Projekts. [Cloudflare R2 zur EU-Jurisdiktion](https://developers.cloudflare.com/r2/reference/data-location/)

## Anforderungen trennen

| Bereich | Prüfpunkte |
|---|---|
| Lokale Apps | Dateien ohne Login öffnen, sichern und exportieren. Verhalten bei Ausfall und Kündigung festlegen. |
| OpenPro | Einmalkauf nachweisen, wiederherstellen und möglichst offline nutzen. |
| OpenCloud | Optionale Anmeldung, Dateispeicher, geräteübergreifender Sync, Konflikte, Backups, Versionen, Links, Export und Löschung. |
| Spätere Onlinefunktionen | Gemeinsames Bearbeiten, Hosting für Sites, Antworten für Forms, Projektsync für Harness. |
| OpenCredits | Zahlungen, Guthabenbuch, serverseitig geschützte Anbieterschlüssel, Verbrauchsmessung, Kostenlimits, Erstattungen. |

## Offene Prüfungen für den Betrieb

- Fixkosten bei null Nutzern sowie Kosten bei 10 und 100 aktiven Cloud-Konten ermitteln. Speicher, Downloads, Anfragen, Authentifizierung, Datenbank, Funktionen, Backups und Zahlungsgebühren einrechnen.
- Harte Ausgabenlimits von reinen Warnungen unterscheiden. Verhalten bei ausgeschöpftem Guthaben testen.
- Datenregionen, Auftragsverarbeitung, Verschlüsselung, Zugriffstrennung und Anbieterwechsel prüfen.
- Bedingungen für die Weitervermittlung von KI-Nutzung je Modellanbieter und Zahlungsregeln der App-Stores klären.
- Beurteilen, ob ein Anbieter alles abdeckt oder ob Speicher und KI-Abrechnung getrennt sinnvoller sind.
