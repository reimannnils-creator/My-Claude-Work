---
name: packlab
description: Prüft Minecraft-Bedrock-Add-ons, Texture Packs und UI-Packs (JSON-UI) (.mcaddon/.mcpack oder Ordner), lädt sie in Mojangs offiziellem Server für den originalen Content-Log und macht Screenshots und Kamerafahrten auf der CPU. Nutzen, sobald ein Add-on, Texture Pack oder Vibrant-Visuals-Pack oder UI-Pack (Startscreen, HUD, Container) gebaut, geändert, repariert oder ausgeliefert wird, oder wenn Bilder oder ein Video davon gefragt sind.
---

# PackLab benutzen

1. Fehlt `~/.cache/packlab/vanilla` oder `~/.cache/packlab/bds`: `packlab/packlab setup --accept-eula`. Der Server braucht die Hosts `www.minecraft.net` und `net-secondary.web.minecraft-services.net`.
2. `packlab/packlab test <pack> -o <ordner>` ausführen und **jedes Bild mit Read ansehen**, nicht nur den Exit-Code werten.
3. Fehler beheben, erneut testen, bis Prüfung und Original-Log sauber sind. Danach erst ausliefern.
4. `test` platziert im Server jeden Block, beschwört jede Entity und lädt jede Struktur. Weitere Abläufe mit `--command "function ns:start"` auslösen.
5. Bewegung prüfen: `shot --state walk --at 0.25`, dann `--at 0.5`; Video: `film --move orbit`.
6. PBR-Packs mit `--vv` bei `--time 0.1`, `0.24` und `0.5` ansehen.
7. UI-Packs: `packlab ui <pack> --device desktop --device ipad` und jedes Bild ansehen. Zustände einzeln prüfen: `--hover`, `--pressed`, `--toggle gruppe=1`, `--set 'title="marker:…"'`. Meldungen unter „JSON-UI“ (fehlende Vorlage, tote Button-ID, unbekanntes Binding, fehlende Textur) vor dem Ausliefern beheben. `--tree` zeigt, wo ein Element wirklich liegt.

Grenzen ehrlich nennen, siehe Tabelle in `packlab/README.md`: Vibrant Visuals ist eine Näherung, Partikel und `.material.bin` werden nicht gezeichnet, bei UI-Bildern stammt der Spielstand von PackLab und Ore-UI-Menüs sind nicht änderbar, reine Client-Meldungen stehen nicht im Server-Log.
