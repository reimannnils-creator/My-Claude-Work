# YouTube-Upload per API (Schritt für Schritt)

Das Skript `upload_youtube.py` lädt die fertigen Shorts mit Titel, Beschreibung, Tags und geplanter Veröffentlichungszeit hoch. Es läuft auf **deinem Computer**.
Alles unten ist einmalige Einrichtung (ca. 20–30 Minuten). Die Menüs bei Google ändern sich ab und zu: Wenn ein Name leicht anders heißt, nimm den ähnlichsten.

## 1. Google-Cloud-Projekt anlegen
1. Öffne https://console.cloud.google.com/ und melde dich mit **dem Google-Konto an, dem dein YouTube-Kanal gehört**.
2. Oben links auf die Projektauswahl klicken → **Neues Projekt** → Name `xx-animations-upload` → **Erstellen**. Danach das neue Projekt oben auswählen.

## 2. YouTube Data API v3 einschalten
1. Öffne https://console.cloud.google.com/apis/library/youtube.googleapis.com
2. Prüfe oben, dass dein Projekt ausgewählt ist → **Aktivieren**.

## 3. Zustimmungsbildschirm (OAuth) einrichten
1. Öffne https://console.cloud.google.com/auth/overview → **Los geht's** (oder „Erste Schritte").
2. App-Name: `XX_animations Upload`; Support-E-Mail: deine Adresse → Weiter.
3. Zielgruppe: **Extern** → Weiter. Kontakt-E-Mail: deine → Weiter → Bedingungen akzeptieren → **Erstellen**.
4. Links **Zielgruppe** (https://console.cloud.google.com/auth/audience):
   - Bei **Testnutzer** → **Add users** → deine Google-Adresse eintragen → Speichern.
   - **Wichtig:** Solange der Status „Testing" ist, laufen Anmeldungen nach **7 Tagen** ab. Klicke deshalb auf **App veröffentlichen / In Produktion setzen** und bestätige. (Es erscheint später die Warnung „Google hat diese App nicht überprüft" – bei deiner eigenen App ist das normal.)
5. Links **Datenzugriff** (https://console.cloud.google.com/auth/scopes) → **Bereiche hinzufügen oder entfernen** → in der Suche `youtube.upload` eingeben →
   den Eintrag `https://www.googleapis.com/auth/youtube.upload` ("Videos auf YouTube verwalten/hochladen") anhaken → **Aktualisieren** → **Speichern**.

## 4. OAuth-Client (die Schlüsseldatei) erzeugen
1. Öffne https://console.cloud.google.com/auth/clients → **Client erstellen**.
2. Anwendungstyp: **Desktop-App**; Name: `uploader` → **Erstellen**.
3. Im Fenster **JSON herunterladen** klicken. Die Datei heißt `client_secret_….json`.
4. Benenne sie in **`client_secret.json`** um und lege sie in den Ordner `XX_animations/youtube/` (neben `upload_youtube.py`).
   Diese Datei ist geheim: nicht weitergeben, nicht ins Internet stellen (steht schon in `.gitignore`).

## 5. Programme installieren (Windows)
1. Python: https://www.python.org/downloads/ → Installer starten → **„Add python.exe to PATH" anhaken** → Install Now.
2. Den Projektordner holen: Auf GitHub das Repository `reimannnils-creator/my-claude-work` öffnen, Branch `claude/gifted-planck-jwuydv` wählen → **Code → Download ZIP** → entpacken
   (oder `git clone`, wenn du Git hast). Die fertigen Videos liegen darin unter `XX_animations/episodes/<Folge>/out/<Folge>.mp4`.
3. Eingabeaufforderung öffnen (Windows-Taste, `cmd`, Enter) und in den Ordner wechseln, z. B.:
   ```
   cd C:\Users\DEINNAME\Downloads\my-claude-work-claude-gifted-planck-jwuydv\XX_animations\youtube
   pip install -r requirements.txt
   ```

## 6. Einmal anmelden
```
python upload_youtube.py auth
```
Der Browser öffnet sich. Wähle das Google-Konto mit deinem Kanal (bei mehreren Kanälen: den richtigen im nächsten Schritt wählen).
Kommt „Google hat diese App nicht überprüft": **Erweitert → „XX_animations Upload (unsicher) öffnen"** → die Berechtigung zum Hochladen erlauben.
Danach steht im Fenster „Die Authentifizierung ist abgeschlossen" und es liegt eine `token.json` im Ordner.

## 7. Erst ein Testvideo (privat)
Der wichtigste Schritt: Wir prüfen, ob dein Projekt wirklich veröffentlichen darf.
```
python upload_youtube.py upload --only 45_math_point-one-plus-point-two --privacy private
```
Das Skript zeigt Fortschritt und am Ende einen Studio-Link. Öffne ihn und schau in YouTube Studio → Inhalte:
- **Normal privat, du kannst es auf „Öffentlich" stellen:** alles gut → weiter mit Schritt 8.
- **Meldung wie „Dieses Video wurde über einen nicht bestätigten API-Dienst hochgeladen und ist gesperrt":** Google sperrt Uploads aus neuen, ungeprüften API-Projekten auf „privat",
  bis das Projekt geprüft wurde. Dann das Formular „YouTube API Services – Audit and Quota Extension" ausfüllen:
  https://support.google.com/youtube/contact/yt_api_form (Zweck: eigener Kanal, eigene Videos, Upload-Automatisierung). Das dauert, bis dahin lädst du per Hand in Studio hoch
  (mit `plan.csv` als Textvorlage). Gesperrte Videos kannst du löschen.

## 8. Vorschau und Hochladen mit Zeitplan
Titel/Beschreibung/Tags stehen in `plan.csv` (Texteditor/Excel; oder `make_plan.py` ändern und neu ausführen). Bereits hochgeladene Folgen merkt sich `uploaded.json`.
Welche Folgen du schon online hast, lösche aus `plan.csv` die entsprechenden Zeilen (oder lade nur gezielt mit `--only` hoch).
```
python upload_youtube.py plan --first-day 2026-11-17 --times 15:30,17:00,18:30
python upload_youtube.py upload --dry-run --limit 3 --first-day 2026-11-17 --times 15:30,17:00,18:30
python upload_youtube.py upload --limit 3 --first-day 2026-11-17 --times 15:30,17:00,18:30
```
- `--times` lädt die Videos als **privat mit Veröffentlichungszeit** hoch, YouTube stellt sie zu den Uhrzeiten (deutsche Zeit) selbst auf öffentlich.
- Ohne `--times`: `--privacy public` veröffentlicht sofort, `--privacy unlisted` = nicht gelistet.
- Pro Tag höchstens etwa **6 Uploads** (Kontingent 10 000 Einheiten, jedes Video ≈ 1 600). Den Zähler siehst du unter https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas

## Hinweise
- Videos sind hochkant (9:16) und unter 3 Minuten → YouTube zeigt sie als Short. `#shorts` steht in der Beschreibung.
- „Kinderinhalt" ist auf **Nein** gesetzt. Prüfe bei Bedarf die YouTube-Richtlinien zu KI-Stimmen/Synthetic-Media-Kennzeichnung für deine Videos.
- Der 16:9-Jingle (Folge 35) ist nur ein Baustein und nicht in `plan.csv`.
- Fehler `quotaExceeded`: Tageskontingent aufgebraucht, morgen weitermachen. Fehler `invalid_grant`: `python upload_youtube.py auth` erneut ausführen.
- Das Skript kann nichts außer Hochladen (Berechtigung `youtube.upload`); löschen/ändern kannst du nur in Studio.
