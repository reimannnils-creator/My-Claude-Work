# Menüband der Suite (für alle zwölf Apps)

Ziel (Nutzerwunsch, wörtlich): „eine Leiste, und davon abhängig eine Leiste darunter“ wie PowerPoint im Web, mit allen Funktionen und mehr.
Oben Titelzeile (Symbol, Name, Suche Alt+Q, Rückgängig/Wiederholen/Verlauf/Darstellung, Exportieren), darunter die Registerkarten
(`Datei` | app-eigene Tabs | `Ansicht` | `Hilfe`), darunter die Gruppenleiste der gewählten Registerkarte. Der Kern (`shared/core.js`, `shared/studio.css`) ist fertig und gehört dem Hauptagenten: NICHT ändern. Wenn etwas im Kern fehlt, in der Abschlussmeldung beschreiben.

## API (aus `../../shared/core.js` importieren)
`B, M, S, NUM, CL, T, MI` plus bestehende `ic, menu, dialog, ask, toast, $, $$`.
- `B(icon, label, run, {title, on:()=>bool, enabled:()=>bool})` Schaltfläche (Symbol + Beschriftung). `icon` = Schlüssel aus `IC` in core.js oder `null` (automatisch nach Stichwort). Eigene Symbole: neue Schlüssel NICHT in core.js eintragen; stattdessen `IC.meinSymbol = '<path .../>'` in der App (IC ist ein exportiertes Objekt, Mutation ist erlaubt) vor dem Aufruf.
- `M(icon, label, items | ()=>items)` Schaltfläche mit Aufklappmenü. Einträge `{label, kbd?, run, icon?}` oder `'-'`.
- `S(label, [[wert,text],…], get, set, {w})` Auswahlfeld, `NUM(label, get, set, min, max, step, {w})` Zahlenfeld, `CL(label, get, set)` Farbfeld, `T(text)` Hinweistext.
- `MI(items)` macht aus Menüeinträgen Einzel-Schaltflächen (eine Gruppe).
- `api.refreshRibbon()` nach Zustandsänderungen, die `on/get/enabled` beeinflussen (läuft außerdem automatisch bei Auswahl-/Zeigerereignissen und nach `api.commit`).

## Einhängen
In der App (`createApp({... ribbon })`):
```js
ribbon: (api, G, pick) => [
  { id: 'Start',    groups: [ G(0), G(1,2), [B('plus','Neue Folie', addSlide), M(null,'Layout', LAYOUT_ITEMS)] ] },
  { id: 'Einfügen', groups: [ … ] },
  …
]
```
- `G(i, …)` liefert die Knoten der i-ten Gruppe der bisherigen Werkzeugleiste (`.os-tools` in `mount()`, getrennt an `.sep`). Die Knoten werden VERSCHOBEN (IDs und Handler bleiben), nicht kopiert. Nicht verwendete alte Gruppen bleiben unsichtbar im DOM (einzeln nutzbar mit `pick('#id')`). `console.info('[ribbon] nicht zugeordnete Elemente: n')` zeigt Reste.
- Ohne `cfg.ribbon` erzeugt der Kern eine einzige Registerkarte „Start“ aus allen alten Gruppen.
- `Ansicht` und `Hilfe` ergänzt der Kern (Erscheinungsbild, Glas, Vollbild, Drucken, Hilfe, Tastenkombinationen, Befehle suchen, Informationen, Versionsverlauf). Eigene Gruppen mit `id:'Ansicht'` werden davor eingefügt.
- Alte Hilfsmenüs der Form `menu($('#m-ins'), [...])` („Einfügen ▾“, „Überprüfen ▾“ …) sollen verschwinden: Einträge in Konstanten auslagern und als Gruppen/`M(...)` in die passenden Registerkarten legen. Alte Knöpfe `#m-…` aus dem Mount-HTML entfernen.
- Alles, was jede Registerkarte braucht, muss ohne Mausverrenkung auf Bildschirmbreiten ab 1100 px lesbar sein (Leiste scrollt horizontal; wichtige Dinge nach links).

## Qualitätsmaßstab (verbindlich)
1. Mindestens **50 verschiedene, echt funktionierende Befehle** pro App im Menüband (Zählung: Schaltflächen + Menüeinträge + Auswahl-/Zahlen-/Farbfelder). Keine Platzhalter, kein „kommt bald“, keine toten Knöpfe. Jeder neue Befehl wird im Browser mit Playwright ausgelöst und sein Ergebnis geprüft (DOM/Dokumentzustand), nicht nur „kein Fehler“.
2. Registerkarten wie bei PowerPoint/Word/Excel im Web, wo es passt (Start, Einfügen, Zeichnen, Entwurf/Layout, Übergänge, Animationen, Bildschirmpräsentation, Überprüfen, Ansicht, Hilfe, bei Excel Formeln/Daten, bei Bild/Video/Audio die jeweils branchenüblichen). Funktionslisten stehen in `docs/recherche/m365-*.md`, `docs/recherche/kreativ-shortcuts.md`, `docs/RECHERCHE-MATRIX.md`, `docs/FUNKTIONSSTAND.md`.
3. Nutzer vor Datenverlust schützen: alles läuft durch `api.commit('Label')` (Rückgängig), Speichern lokal wie bisher, Exporte unverändert lauffähig (`tests/suite-exports.cjs` muss für die App weiter bestehen).
4. Aussehen: Apple-Pro-Stil wie in `shared/studio.css`; kein KI-Look, keine Ladeanimationen, keine Verlaufsflächen, keine Emojis, keine Gimmicks. Beschriftungen deutsch, knapp, wie Office-Deutsch. Tooltips (`title`) mit Tastenkürzel.
5. Tastenkürzel dort ergänzen, wo Office sie hat (und in `cfg.keys` eintragen).
6. Nichts außerhalb des eigenen App-Ordners ändern (`apps/<id>/`), außer `tools/apps.json`-Metadaten nur nach Absprache. Insbesondere nicht `shared/*`.

## Prüfen
`cd open-suite && python3 -m http.server <eigener Port> &` (Port je App: 8200 + laufende Nummer, siehe Auftrag). Seite: `http://127.0.0.1:<port>/apps/<id>/index.html#beispiel` (`#neu` = leer). Playwright: `require('playwright')`, `chromium.launch()` ohne Optionen. Für jede Registerkarte Screenshot (1500×900) ansehen, jede neue Funktion auslösen, Konsole auf Fehler prüfen (`page.on('pageerror')`). Danach `node tests/suite-exports.cjs http://127.0.0.1:<port>/apps/ <ausgabeordner>` für die eigene App sinngemäß (Skript akzeptiert eine App-Liste? sonst Export der eigenen App von Hand auslösen und Datei validieren).
Server am Ende beenden (nur den selbst gestarteten Prozess).
