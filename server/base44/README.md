# better/vok Backend (Base44)

Base44-App **bettervok-backend**: HTTP-JSON-Endpunkte für die iOS-App better/vok (Codes einlösen, Bestenliste) plus Admin-Seite zum Erzeugen von Codes.

- App-ID: `6b1ac9706f8f173dcb778421`
- App-URL: https://bettervok-backend-cb778421.base44.app
- Editor: https://app.base44.com/apps/6b1ac9706f8f173dcb778421/editor/preview
- Framework: TanStack Start (Server-Routen unter `src/routes/api/public-routes/`, ohne Login aufrufbar)

## Endpunkt-Basis-URL

```
https://bettervok-backend-cb778421.base44.app/api/public-routes
```

| Endpunkt | URL |
| --- | --- |
| redeem | `POST https://bettervok-backend-cb778421.base44.app/api/public-routes/redeem` |
| sync | `POST https://bettervok-backend-cb778421.base44.app/api/public-routes/sync` |
| board | `POST https://bettervok-backend-cb778421.base44.app/api/public-routes/board` |
| Admin | `https://bettervok-backend-cb778421.base44.app/admin` (Login nötig, nur Rolle admin) |

Alle: `Content-Type: application/json`, Antwort immer HTTP 200 mit `ok:true/false`; nur bei Serverfehler HTTP 500 `{ok:false,error:"server"}`. Ungültiges JSON oder fehlende/ungültige Felder: `{ok:false,error:"bad_request"}`. CORS ist offen (`*`), `OPTIONS` antwortet 204. `GET` liefert `method_not_allowed`.
`deviceId`: 6 bis 100 Zeichen aus `A-Za-z0-9._:-` (eine UUID passt).

### redeem

Request: `{deviceId, code}`. Code wird normalisiert (klein, Bindestriche und Leerzeichen entfernt), muss dann `^[a-z1-9]{16}$` sein.

Prüfreihenfolge: `invalid` (gibt es nicht, inaktiv oder Format falsch), `expired`, `already` (dieses Gerät hat ihn schon), `used` (maxRedemptions erreicht). Bewusst `already` vor `used`, damit ein Gerät, das einen 1x-Code schon hat, "already" sieht.

Erfolg:
```json
{"ok":true,"reward":{"gems":100,"pilze":5,"iconId":"streak30","plan":"max","planDays":30,"planUntil":"2027-01-09T15:58:04.239Z"}}
```
`planUntil` = ISO-Datum (Einlösezeitpunkt + planDays) oder `null` (für immer oder kein Plan). `iconId` leer = kein Symbol. Fehler: `{"ok":false,"error":"invalid|expired|used|already|bad_request"}`; selten `busy` (nach 6 verlorenen Rennen um denselben Code).

Atomarität: Einlösen erhöht `redemptions` per bedingtem Update auf die eine Code-ID (`redemptions == gelesener Wert`, Bedingung wird beim Schreiben erneut geprüft, Ergebnis `updated == 1`). Verlierer lesen neu und bekommen `used`. Doppelklick desselben Geräts wird nachträglich erkannt (nur die älteste Redemption zählt).

### sync

Request: `{deviceId, name, avatar, totalXp, monthXp, weekXp, monthKey, weekKey}` → `{ok:true}`.
- `totalXp` steigt nur (max aus alt/neu).
- `monthKey`/`weekKey` (Formate `2026-12`, `2026-W50`) gleich dem gespeicherten: max(alt, neu); sonst werden Wert und Key überschrieben. Formal ungültige Keys werden ignoriert.
- `name` auf 24 Zeichen gekürzt, Steuerzeichen entfernt, leer → "Igel". `avatar` max. 40 Zeichen.
- XP-Werte: ganze Zahlen, begrenzt auf 0 bis 10 000 000.
- `{deviceId, delete:true}` löscht die Gerätezeile (Datenschutz). Die Redemptions bleiben erhalten, damit Codes nicht erneut einlösbar werden.

### board

Request: `{deviceId, scope:"all"|"month"|"week"}` (deviceId optional, dann `me:null`). Falscher scope → `bad_request`.
```json
{"ok":true,"total":12,"entries":[{"rank":1,"name":"Igel 1","avatar":"a1","xp":1200,"frame":"diamond","me":false}],"me":{"rank":3,"xp":1000,"frame":"emerald"}}
```
- Nur Geräte mit XP > 0 im Zeitraum. `month`/`week` zählen nur, wenn der gespeicherte Key dem aktuellen Monat bzw. der aktuellen ISO-Woche in Europe/Berlin entspricht.
- Sortierung: XP absteigend, Gleichstand: früheres `lastSeen`, dann früheres Anlegen. `entries` = die ersten 100, `total` = Anzahl aller. `me` = null, wenn das Gerät nicht auf der Liste steht.
- `frame`: Rang 1 `diamond`, 2 `sapphire`, 3 `emerald`, sonst `gold`. Bei `total > 10` bekommen die letzten 5 Plätze `null`; bei `total <= 10` hat jeder einen Rahmen.
- Die `deviceId` wird nie ausgegeben (geprüft).

## Admin-Seite `/admin`

Nur mit Base44-Login (Gate `src/routes/_authed.jsx`) und nur Rolle `admin` (Server-Funktionen prüfen `context.user.role === "admin"`, sonst 403). Formular: Anzahl 1 bis 200, Gems, Pilze, Symbol (keins, super, max, streak30, streak100, streak200, streak365), Plan (keiner/Super/Max), Dauer (für immer oder X Tage), Einlösungen pro Code, Ablaufdatum, Notiz. Mehrere Inhalte pro Code möglich. Codes: 16 Zeichen aus `a-z1-9` (35 Zeichen) per `crypto.getRandomValues` mit Rejection Sampling, eindeutig gegen vorhandene Codes, angezeigt als `xxxx-xxxx-xxxx-xxxx`, einzeln oder alle kopierbar. Darunter die Liste aller Codes mit Einlösungen, Status und Knopf "deaktivieren" (und wieder "aktivieren"). Auth-Seiten (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/mfa`) sind die Boilerplate der App, weil sie "custom auth" nutzt.

## Entities (Quelle: `functions/entities/*.jsonc`)

`Device`, `Code`, `Redemption` wie in der Vorgabe. Alle vier Operationen (read, create, update, delete) sind per RLS auf `user_condition: {role: "admin"}` gesperrt; die öffentlichen Endpunkte laufen mit Service-Rechten (`asServiceRole`). Ein anonymer direkter Zugriff über die Base44-REST-API liefert leere Listen bzw. "Permission denied" (geprüft). Codes werden in keiner öffentlichen Antwort aufgelistet.

## Quellcode

In `functions/` liegt eine Kopie des Codes aus der App:
- `vok.server.js` → `src/lib/vok.server.js` (gesamte Logik: redeem, sync, board, Code-Generator)
- `redeem.js`, `sync.js`, `board.js` → `src/routes/api/public-routes/`
- `server-fns.js` → `src/lib/server-fns.js` (Admin-Funktionen)
- `admin.jsx` → `src/routes/_authed/admin.jsx`
- `entities/*.jsonc` → `base44/entities/`

Die Wahrheit liegt in der Base44-App; diese Kopie ist ein Stand vom 2026-12-10.

## Betrieb

- Änderungen: Dateien in der App ändern (Editor oder Code-Tools), dann `POST /api/apps/{app_id}/deploy` (Veröffentlichen). Ohne Deploy greift die Live-URL nicht.
- Debug: in `src/lib/vok.server.js` `DEBUG = true` setzen, dann enthält eine 500-Antwort `detail`. Danach wieder `false` und neu veröffentlichen.
- Admin-Konto: Die App hat bereits einen Besitzer-Nutzer mit Rolle `admin`. Weitere Admins per Einladung mit Rolle admin. Wer sich selbst registriert, bekommt Rolle `user` und sieht auf `/admin` nur "Kein Zugriff".
- Testdaten: Alle Test-Codes, -Redemptions und -Geräte wurden nach den Tests gelöscht (Entities leer).
- Missbrauchsschutz: kein Rate-Limit eingebaut. Code-Raten ist praktisch unmöglich (35^16 Möglichkeiten). `sync` ist ohne Anmeldung offen: ein manipulierter Client kann beliebige XP (bis 10 Mio.) melden; das ist durch die Vorgabe (Geräte-ID statt Login) so gegeben.

## Testergebnisse (2026-12-10, gegen die veröffentlichte URL, curl)

redeem:
- Code mit Gems 100, Pilze 5, Symbol streak30, Max 30 Tage, 1 Einlösung: Gerät A `ok` (planUntil +30 Tage), Gerät A nochmal (auch mit Großbuchstaben/Bindestrichen) `already`, Gerät B `used`.
- Müll (`muell`, nicht vorhandener 16-Zeichen-Code) `invalid`; abgelaufener Code `expired`; deaktivierter Code `invalid`; kaputtes JSON `bad_request`.
- Code mit 2 Einlösungen, Plan Super für immer: A `ok` (planUntil null), B `ok`, C `used`.
- Parallel (8 Geräte gleichzeitig): Code mit 1 Einlösung genau 1x `ok`, 7x `used`; Code mit 3 Einlösungen genau 3x `ok`, 5x `used`.

sync/board:
- 12 Geräte gleichzeitig angelegt: `all` und `month` je total 12, Rahmen diamond/sapphire/emerald, Rang 4 bis 7 gold, Rang 8 bis 12 `null` (n > 10); `week` nur die 4 Geräte mit Wochen-XP.
- `me` korrekt (Rang/XP/Rahmen), `null` bei 0 Wochen-XP; deviceId kommt in keiner Antwort vor.
- totalXp sinkt nicht (Resync mit weniger XP bleibt); Name mit 36 Zeichen auf 24 gekürzt, leerer Name "Igel"; 99 999 999 999 XP auf 10 000 000 begrenzt, negative und nicht-numerische Werte auf 0.
- Key-Wechsel: Gerät mit altem Monatskey (2026-11) zählt nicht im Monats-Board, Gerät mit Wochenkey 2026-W51 nicht im Wochen-Board.
- Bei 10 Geräten haben alle einen Rahmen; Gleichstand: früher synchronisiertes Gerät steht höher.
- `{delete:true}` entfernt die Zeile; danach `total 0`.
- Lokal (Node): ISO-Wochen in Europe/Berlin korrekt (u. a. 2026-12-31 und 2027-01-01 = 2026-W53, 2027-01-04 = 2027-W01, 2024-12-30 = 2025-W01); 20 000 Codes: alle gültig, alle eindeutig, alle 35 Zeichen etwa gleich häufig, nie eine 0.

Sicherheit: anonymer Direktzugriff auf Code/Device/Redemption über die Base44-API liefert leere Listen, Anlegen wird mit "Permission denied" abgelehnt.

## Nicht getestet

- Die Admin-Seite im Browser (Login, Formular, Kopieren, Deaktivieren): kein Login in dieser Umgebung möglich. Gebaut und fehlerfrei kompiliert (Lint und Build ok), `/admin` liefert anonym die App-Hülle; die Admin-Server-Funktionen (`adminListCodes`, `adminCreateCodes`, `adminSetActive`) wurden nicht aufgerufen. Die Logik des Code-Generators wurde lokal geprüft (siehe oben).
- Anmelde-Weg des Besitzers: wie er sich auf `/login` anmeldet (E-Mail mit Passwort über "Passwort vergessen" oder Google), ist ungeprüft.
- Aus der echten iOS-App (URLSession) wurde nichts aufgerufen.
