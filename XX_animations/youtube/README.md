# YouTube-Upload

## Einfachster Weg: Zernio (empfohlen, ohne Google Cloud)
`zernio_upload.py` lädt über den Dienst [Zernio](https://zernio.com) hoch (Gratis: erste 2 Konten, unbegrenzte Beiträge). Zernio hat die Google-App, du brauchst nichts bei Google einzurichten.
Einmalig: Konto bei Zernio anlegen → im Dashboard den YouTube-Kanal verbinden → API-Schlüssel kopieren und als `ZERNIO_API_KEY` setzen (Umgebungsvariable oder Zeile in `youtube/.env`, ist gitignored).
```
python zernio_upload.py accounts                                   # prüft den Schlüssel
python zernio_upload.py plan   --first-day 2026-11-17 --times 15:30,17:00,18:30
python zernio_upload.py upload --only 44_math_rope-around-earth --visibility private --now      # privater Test
python zernio_upload.py upload --limit 3 --first-day 2026-11-17 --times 15:30,17:00,18:30       # 3 Videos, öffentlich zu den Uhrzeiten
```
Titel/Beschreibung/Tags aus `plan.csv`, schon Hochgeladenes merkt sich `uploaded.json`. Getestet: Upload als privates Video, Studio-Link kommt aus `uploaded.json` bzw. der Ausgabe.
Ein Video pro Aufruf mit eigenem Termin (Reihenfolge und Uhrzeit frei wählbar), z. B. der Stand vom 18.11.2026:
```
python zernio_upload.py upload --only 61_math_pizza-size            --first-day 2026-11-20 --times 15:00
python zernio_upload.py upload --only 66_longform_minecraft-numbers --first-day 2026-11-21 --times 17:00
```
**Longform (16:9):** Die Zeilen 66–68 in `plan.csv` liest `make_plan.py` aus der `UPLOAD.md` der Folge (Titel, Beschreibung mit Kapiteln, Tags, Erstkommentar). Beim Upload hängt das Skript `out/thumbnail.png` als eigenes Vorschaubild an (`mediaItems[].thumbnail`)
und setzt `platformSpecificData.firstComment` (Zernio schreibt den Kommentar direkt nach dem Upload; **anpinnen geht nur von Hand in YouTube Studio**: Kommentar → ⋮ → „Anheften"). Shorts bekommen kein eigenes Vorschaubild und keinen Erstkommentar.
Termine werden in Zernio als „scheduled" gespeichert (Liste: `GET /v1/posts?status=scheduled`); bis zur Uhrzeit lässt sich ein Beitrag im Zernio-Dashboard noch ändern oder löschen.
Schon hochgeladene (geplante) Folgen sofort veröffentlichen, ohne zweiten Upload (aktualisiert den Beitrag mit `publishNow`):
```
python zernio_upload.py publish --only 61_math_pizza-size 66_longform_minecraft-numbers
```
**Eigene Vorschaubilder brauchen einen telefonverifizierten Kanal.** Ohne Verifizierung nimmt YouTube das Thumbnail nicht an (Fehler 403 „doesn't have permissions to upload and set custom video thumbnails"); der Upload selbst klappt trotzdem, das Video zeigt dann einen automatischen Frame.
Verifizieren: https://www.youtube.com/verify (Telefonnummer, SMS-Code). Danach setzt dieser Befehl die Thumbnails der schon veröffentlichten Longforms nach:
```
python zernio_upload.py thumbnail --only 66_longform_minecraft-numbers 67_longform_math-paradoxes
```
(Alternativ in YouTube Studio → Inhalte → Video → Vorschaubild hochladen, die Dateien liegen in `episodes/<Folge>/out/thumbnail.png`.)
Statistiken (alle Videos, Likes, Kommentare, Abos): `python zernio_stats.py` (optional `--comments 5`, `--json`).
Vollständige Kanal-Aufnahme (alle Videos mit Aufrufen, Likes, Kommentaren, Abo-Verlauf, Auswertung nach Format/Startzeit/Tag, Videos ohne Kommentar, offene Kommentare, Lager): `python3 channel_audit.py` (ca. 2 Minuten, schreibt `CHANNEL_INVENTORY.md` und `channel_inventory.csv`; `--no-comments` überspringt die Kommentarabfrage).
Der Rest dieser Datei beschreibt den Weg über die Google-API (aufwendiger, nur wenn nötig).

# YouTube-Upload per Google-API (Schritt für Schritt)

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
```
python upload_youtube.py upload --only 45_math_point-one-plus-point-two --privacy private
```
Das Skript zeigt Fortschritt und am Ende einen Studio-Link. Öffne ihn in YouTube Studio → Inhalte und prüfe, ob du das Video auf „Öffentlich" stellen kannst.
Stand der Dinge (Google-Doku, geprüft am 15.11.2026): Seit **2. November 2026** zwingt Google Uploads aus ungeprüften API-Projekten **nicht mehr** auf „privat"
(die alte Regel vom 28.07.2020 wurde aufgehoben). Falls dein Video trotzdem gesperrt/privat bleibt, siehe https://support.google.com/youtube/contact/yt_api_form (Prüfformular);
dann lädst du per Hand in Studio hoch und nimmst die Texte aus `plan.csv`.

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
- Kontingent: Uploads haben seit Juni 2026 ein eigenes Kontingent, Standard **100 Uploads pro Tag** (die Kosten pro Upload wurden im Dezember 2025 von etwa 1 600 auf etwa 100 Einheiten gesenkt). Den Zähler siehst du unter https://console.cloud.google.com/apis/api/youtube.googleapis.com/quotas

## Hinweise
- Videos sind hochkant (9:16) und unter 3 Minuten → YouTube zeigt sie als Short. `#shorts` steht in der Beschreibung.
- „Kinderinhalt" ist auf **Nein** gesetzt. Prüfe bei Bedarf die YouTube-Richtlinien zu KI-Stimmen/Synthetic-Media-Kennzeichnung für deine Videos.
- Der 16:9-Jingle (Folge 35) ist nur ein Baustein und nicht in `plan.csv`.
- Fehler `quotaExceeded`: Tageskontingent aufgebraucht, morgen weitermachen. Fehler `invalid_grant`: `python upload_youtube.py auth` erneut ausführen.
- Das Skript kann nichts außer Hochladen (Berechtigung `youtube.upload`); löschen/ändern kannst du nur in Studio.

## Variante B: Claude lädt aus der Cloud hoch (ohne Python auf deinem PC)
Das Skript hat dafür `upload --http`. Ablauf (geht auch am iPad/Handy im Browser):
1. https://developers.google.com/oauthplayground öffnen.
2. Links in der Liste **YouTube Data API v3** aufklappen und `https://www.googleapis.com/auth/youtube.upload` anhaken (oder unten bei „Input your own scopes" eintragen) → **Authorize APIs** → dein Kanal-Konto wählen, erlauben.
3. **Exchange authorization code for tokens** klicken. Den **Access token** kopieren (gilt etwa 1 Stunde, nur zum Hochladen, nicht zum Löschen oder Ändern).
4. Mir sagen „bereit". Ich öffne ein sicheres Formular, in das du den Token einträgst (ich sehe ihn nie), und lade dann die Videos hoch.
Hinweis: Das Kontingent der Playground-App wird von vielen Nutzern geteilt. Kommt `quotaExceeded`, trage oben rechts (Zahnrad) **Use your own OAuth credentials** ein
(Client-Typ „Webanwendung" in der Google Cloud, Redirect-URI `https://developers.google.com/oauthplayground`) und wiederhole Schritt 2–3.
