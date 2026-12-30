# Formulare von mehreren Spielern bedienen (`uiplay`)

```bash
packlab/packlab uiplay MeinAddon.mcaddon --script spiel.json -o ausgabe
```

```json
{"seconds": 6, "fps": 15, "world": "welt.mp4",
 "form": {"title": "abstimmung:Wohin?", "body": "Jeder hat eine Stimme", "buttons": [{"text": "Wald", "icon": "textures/items/apple"}, {"text": "Mine"}]},
 "players": [{"name": "Alex", "mode": "pc", "choice": 1, "at": 2.5}, {"name": "Bob", "mode": "touch", "choice": 0, "at": 3}, {"name": "Cara", "mode": "konsole", "choice": 1, "at": 4}],
 "results": [[2.6, "Alex wählt Mine"]]}
```

- `mode`: `pc` (Maus: Zeiger, Hover, Klick), `touch` (iPad: nur Tippen), `konsole` (Fokus, Steuerkreuz, A). `at` ist der Zeitpunkt der Wahl.
- Ausgabe: `uiplay.mp4` mit einem Feld je Spieler, dazu `world` (Film aus dem Server). Gemeldet werden Button-Größen, fehlende `button.menu_select`-Zuordnung und Probleme des Bildschirms.
- Beispiel-Add-on mit eigener JSON-UI und Script-API: `python3 packlab/demo/make_form_demo.py ordner`. Die Stimmen zählt es im Server, ausgelöst je Spieler mit `{"command": "scriptevent abstimmung:waehlen 1"}` in `way` (siehe [film.md](film.md)).

## Was PackLab dabei nicht kann

- Mojangs Testspieler bedienen keine Menüs. `form.show()` an sie bekommt im Test weder Antwort noch Abbruch. Die Wahl im Server läuft deshalb über einen Testbefehl des Add-ons, der dieselbe Funktion aufruft. Der Antwort-Teil des Formulars (`.then`) bleibt ungetestet.
- Die UI-Bilder und die Server-Welt laufen getrennt. `form`, `choice`, `at` und `results` schreibt man selbst, PackLab liest sie nicht aus dem Server.
- Maus, Touch und Controller sind nachgestellt. Fokus: nächster Button in Richtung, `$focus_override_*` wird nicht beachtet. Keine Scroll-Gesten, keine Tastatur, keine Vibration, keine Sicherheitsränder des iPads.
- Gezeichnet wird von PackLabs JSON-UI-Nachbau, nicht vom Spiel. Vor der Veröffentlichung auf echten Geräten prüfen.
- Animationen: `alpha` und `offset`. Nicht geprüft: `size`, `color`, Ereignis-Animationen beim Drücken.
