# Formulare im Mojang-Server bedienen (`forms`)

Bot-Spieler melden sich als echte Netzwerk-Clients am Server an, bekommen die Formulare des Add-ons und schicken die Antwort, die ein Gerät schicken würde. `form.show()` liefert im Skript `selection`, `formValues` oder den Abbruch.

```bash
packlab/packlab forms MeinAddon.mcaddon --script ablauf.json -o ergebnis.json
```

```json
{"console": [[0.5, "execute as @a run scriptevent mein:menue"]],
 "players": [
  {"name": "Pia", "mode": "pc",      "steps": [{"form": {"button": "Weiter", "after": 1}}, {"form": {"values": ["Nils", true, 7, 2]}}]},
  {"name": "Tom", "mode": "touch",   "steps": [{"form": {"button": 0}}, {"form": {"close": true}}]},
  {"name": "Kim", "mode": "konsole", "steps": [{"form": {"busy": true}}]}]}
```

| Schritt | Wirkung |
|---|---|
| `{"form": {"button": 0}}` oder `"Text"` | Button in ActionForm oder MessageForm (`true` = button1) |
| `{"form": {"values": [...]}}` | ModalForm abschicken: ein Wert je Eingabe (Text, an/aus, Zahl, Index im Dropdown) |
| `{"form": {"close": true}}` / `{"busy": true}` | Abbruch `UserClosed` / `UserBusy` |
| `"after": 1.5` | so lange schaut der Spieler hin |
| `{"say": "hallo"}`, `{"command": "/x"}`, `{"wait": 2}` | Chat, Befehl als Spieler, warten |

- Jedes `form` wartet auf das nächste Formular dieses Spielers (20 s).
- `console`: Serverbefehle, Sekunden nachdem alle da sind. Alternativ löst das Add-on sein Menü selbst aus (Join, Chat, Timer).
- Skripte sehen je `mode`: `inputInfo.lastInputModeUsed` = `KeyboardAndMouse` / `Touch` / `Gamepad`, `clientSystemInfo.platformType` = `Desktop` / `Mobile` / `Console`.
- Ergebnis: `events` (Formulare wie vom Server geschickt, gesendete Antworten, Chat) und `log` (Content-Log).
- Braucht Go (einmaliger Bau aus `packlab/bots`, Bibliothek gophertunnel) und eine Serverversion, die diese zum Spielprotokoll kennt. Nach Server-Updates ggf. `go get -u` in `packlab/bots`.

## Grenzen

- Die Bots klicken nicht in eine gezeichnete Oberfläche. Sie senden das Antwortpaket. Ob ein Button in der JSON-UI des Packs sichtbar und per Controller erreichbar ist, prüft `uiplay` ([uiplay.md](uiplay.md)).
- Nur Server-Formulare aus `@minecraft/server-ui` (ActionForm, MessageForm, ModalForm). Nicht: rein client-seitige JSON-UI-Buttons (erreichen den Server nie), Inventar-/Truhen-Oberflächen, NPC-Dialoge, die neuen datengetriebenen Screens.
- Bots laufen nicht herum und haben keine Schwerkraft. Für Bewegung und Film gibt es die Testspieler aus [film.md](film.md), in einem eigenen Lauf.
- Skripte sehen die Bots wie Spieler. Geräteangaben sind nachgestellt, kein Test auf echten Geräten.
