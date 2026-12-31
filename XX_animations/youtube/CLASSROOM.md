# YouTube automatisieren – Unterrichtsanleitung (GitHub Actions + Secrets)

**Lernziel:** Ein Programm lädt Videos auf YouTube hoch – ohne Passwort im Code, ohne Browser-Tricks. Das ist der Weg, den auch Firmen nutzen:
offizielle **API** + **OAuth** (Zugriff erlauben, ohne das Passwort weiterzugeben) + **Secrets** (geheime Werte gehören nie in den Code).

Warum nicht „im Browser einloggen und klicken"? Google erkennt Automatisierung beim Login, 2-Faktor-Anmeldung lässt sich nicht sauber automatisieren, ein Passwort im Programm wäre
ein Sicherheitsrisiko, und jede kleine Änderung an der Webseite zerstört das Skript. Die API ändert sich selten und gibt klare Fehlermeldungen. Genau darüber lernt man hier mehr.

## Teil 1 – Google einrichten (jede Schülerin / jeder Schüler mit dem eigenen Konto und Kanal)
1. https://console.cloud.google.com/ → neues Projekt (z. B. `yt-schule`).
2. https://console.cloud.google.com/apis/library/youtube.googleapis.com → **Aktivieren**.
3. https://console.cloud.google.com/auth/overview → Zustimmungsbildschirm: Zielgruppe **Extern**, eigene Mail eintragen; unter *Zielgruppe* → **Testnutzer** die eigene Adresse hinzufügen
   (App im Status „Testing" lassen: dann läuft der Token nach 7 Tagen ab – für den Unterricht gut; „In Produktion" macht ihn dauerhaft).
4. *Datenzugriff* → Bereich `https://www.googleapis.com/auth/youtube.upload` hinzufügen.
5. https://console.cloud.google.com/auth/clients → Client erstellen → **Desktop-App** → JSON herunterladen → als `client_secret.json` in `XX_animations/youtube/` speichern.

## Teil 2 – Den Refresh-Token holen (einmal, auf dem eigenen Rechner)
```
pip install -r requirements.txt
python upload_youtube.py auth        # Browser öffnet sich, Zugriff erlauben ("nicht überprüft" → Erweitert → fortfahren)
python upload_youtube.py secrets      # zeigt YT_CLIENT_ID, YT_CLIENT_SECRET, YT_REFRESH_TOKEN
```
Diese drei Werte sind **geheim**: nicht in den Chat, nicht in den Code, nicht in Screenshots.
(Alternative ohne Python: im https://developers.google.com/oauthplayground oben rechts das Zahnrad → „Use your own OAuth credentials" → dort den Client eintragen
(Typ *Webanwendung*, Redirect-URI `https://developers.google.com/oauthplayground`), Bereich `youtube.upload` autorisieren, Refresh-Token ablesen.)

## Teil 3 – Secrets in GitHub speichern
1. Eigenes Repository (Fork dieses Projekts): **Settings → Secrets and variables → Actions → New repository secret**.
2. Drei Secrets anlegen: `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`.
   GitHub zeigt sie danach nie wieder an und blendet sie in den Logs automatisch als `***` aus.

## Teil 4 – Den Workflow starten
1. Die Datei `.github/workflows/youtube-upload.yml` muss im **Standard-Branch** (meist `main`) liegen.
2. Reiter **Actions → YouTube upload → Run workflow.** Zuerst **dry_run = true** (zeigt nur, was gesendet würde), dann ohne Häkchen.
3. Mit `times` werden die Videos privat hochgeladen und YouTube veröffentlicht sie selbst zur geplanten Uhrzeit.
4. Das Skript schreibt hochgeladene Folgen in `uploaded.json`, damit nichts doppelt hochgeladen wird.

## Was dabei gelernt wird
- OAuth 2.0: Zugriffstoken (1 Stunde) und Refresh-Token (langlebig); Berechtigungsumfang (Scope) so klein wie möglich (`youtube.upload`: kann hochladen, aber nichts löschen).
- Secrets statt Passwörter im Code; Eingaben im Workflow nie direkt in Shell-Befehle schreiben (Script-Injection) → Umweg über Umgebungsvariablen, wie in der Workflow-Datei.
- Resumable Upload, Kontingente (Standard 100 Uploads pro Tag), Fehlercodes (`401`, `403 quotaExceeded`, `invalid_grant`).
- Dateien: `upload_youtube.py` (das Programm), `plan.csv` (Daten: Titel/Beschreibung), `.github/workflows/youtube-upload.yml` (Automatisierung).

## Regeln
- Nur eigene Videos auf dem eigenen Kanal. Inhalte und Uploads müssen den YouTube-Nutzungsbedingungen entsprechen; die API-Dienste-Bedingungen verlangen z. B. keine Massen-Spam-Uploads.
- Gelaufene Secrets, die versehentlich öffentlich wurden: sofort unter https://myaccount.google.com/permissions den Zugriff der App entziehen und neu erzeugen.
