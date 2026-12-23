---
name: packlab
description: Prüft Minecraft-Bedrock-Add-ons, Texture Packs und UI-Packs (JSON-UI) (.mcaddon/.mcpack oder Ordner), lädt sie in Mojangs offiziellem Server für den originalen Content-Log und macht 3D-Bilder und Filme auf der CPU: echte Welten mit original bewegten Mobs, Ton, HUD an/aus, klassisch, Vibrant Visuals oder Java-Shader (Complementary Reimagined). Nutzen, sobald ein Add-on, Texture Pack oder Vibrant-Visuals-Pack oder UI-Pack (Startscreen, HUD, Container) gebaut, geändert, repariert oder ausgeliefert wird, oder wenn Bilder oder ein Video davon gefragt sind.
---

# PackLab benutzen

1. Fehlt `~/.cache/packlab/vanilla` oder `~/.cache/packlab/bds`: `packlab/packlab setup --accept-eula`. Der Server braucht die Hosts `www.minecraft.net` und `net-secondary.web.minecraft-services.net`.
2. `packlab/packlab test <pack> -o <ordner>` ausführen und **jedes Bild mit Read ansehen**, nicht nur den Exit-Code werten.
3. Fehler beheben, erneut testen, bis Prüfung und Original-Log sauber sind. Danach erst ausliefern.
4. `test` platziert im Server jeden Block, beschwört jede Entity und lädt jede Struktur. Weitere Abläufe mit `--command "function ns:start"` auslösen.
5. Bewegung prüfen: `shot --state walk --at 0.25`, dann `--at 0.5`; Video: `film --move orbit`. Echte Welt, laufender Spieler (`"camera": {"player": "first"}`), Fernsicht (`"far": 96`), Drehbuch, Looks, HUD und Ton: `packlab/docs/film.md`. Erst klein rendern (`--size 640x360 --fps 10`), drei Einzelbilder ansehen, dann groß.
6. PBR-Packs mit `--vv` bei `--time 0.1`, `0.24` und `0.5` ansehen, Biome mit `--biome desert`. Hat das Pack Subpacks oder Manifest-Einstellungen: jede Variante mit `--subpack` und `--setting name=wert` prüfen. Szenen `ich-sicht` und `himmel-…` entstehen automatisch.
7. UI-Packs: `packlab ui <pack> --device desktop --device ipad` und jedes Bild ansehen. Zustände einzeln prüfen: `--hover`, `--pressed`, `--toggle gruppe=1`, `--set 'title="marker:…"'`. Meldungen unter „JSON-UI“ (fehlende Vorlage, tote Button-ID, unbekanntes Binding, fehlende Textur) vor dem Ausliefern beheben. `--tree` zeigt, wo ein Element wirklich liegt.
8. HUD, eigene Fenster und Menüs: jeden Zustand einzeln zeichnen, **Desktop und iPad**. Skriptwerte: `--set 'title="marker:…"'`, `actionbar`, `scoreboard`; gehaltene Werte: `--set 'before="marker:…"'`; Formulare: `formular --set 'form={"title": "marker:…", "buttons": […]}'`; Unterseiten: `--toggle gruppe=1`; Patches für fremde Packs: `--under Fremd.mcpack`. Die GUI-Größe entscheidet, was sich überlappt: Regler vom Gerät des Nutzers nehmen (`--gui-modifier 0`, `-1` oder `-2`, auch `--profile pocket`), unbekannt = alle drei ansehen. Eine Überlappung nur zusammen mit dem Regler nennen, bei dem sie auftritt. Rechnet das Pack mit Koordinaten: `--set 'position=[120,71,-340]'`, auch negative Werte.

Grenzen ehrlich nennen, siehe Tabelle in `packlab/README.md`: Vibrant Visuals ist eine geeichte Näherung, Partikel und `.material.bin` werden nicht gezeichnet, Java-Shader zeigen Bedrock-Inhalte im Look des Shaders, bei UI-Bildern stammt der Spielstand von PackLab und Ore-UI-Menüs sind nicht änderbar, Größen sind an echten Fotos gemessen, aber nicht auf iPad oder Handy (`packlab/docs/groessen.md`), reine Client-Meldungen stehen nicht im Server-Log.
