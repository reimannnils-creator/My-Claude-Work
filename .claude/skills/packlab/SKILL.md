---
name: packlab
description: Prüft Minecraft-Bedrock-Add-ons und Texture Packs (.mcaddon/.mcpack oder Ordner), lädt sie in Mojangs offiziellem Server für den originalen Content-Log und macht Screenshots und Kamerafahrten auf der CPU. Nutzen, sobald ein Add-on, Texture Pack oder Vibrant-Visuals-Pack gebaut, geändert, repariert oder ausgeliefert wird, oder wenn Bilder oder ein Video davon gefragt sind.
---

# PackLab benutzen

1. Fehlt `~/.cache/packlab/vanilla` oder `~/.cache/packlab/bds`: `packlab/packlab setup --accept-eula`. Der Server braucht die Hosts `www.minecraft.net` und `net-secondary.web.minecraft-services.net`.
2. `packlab/packlab test <pack> -o <ordner>` ausführen und **jedes Bild mit Read ansehen**, nicht nur den Exit-Code werten.
3. Fehler beheben, erneut testen, bis Prüfung und Original-Log sauber sind. Danach erst ausliefern.
4. Inhalte im Server wirklich auslösen: `--command "summon ns:mob 0 5 0"`, `--command "setblock 0 5 0 ns:block"`, `--command "structure load ns:name 0 5 0"`.
5. Bewegung prüfen: `shot --state walk --at 0.25`, dann `--at 0.5`; Video: `film --move orbit`.
6. PBR-Packs mit `--vv` bei `--time 0.1`, `0.24` und `0.5` ansehen.

Grenzen ehrlich nennen, siehe Tabelle in `packlab/README.md`: Vibrant Visuals ist eine Näherung, Partikel, `.material.bin` und JSON-UI werden nicht gezeichnet, reine Client-Meldungen stehen nicht im Server-Log.
