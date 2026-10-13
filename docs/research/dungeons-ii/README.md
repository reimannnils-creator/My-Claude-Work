# Dungeons II – Wiki-Korpus

Auszug aller Seiten des Namensraums „Dungeons II“ im [Minecraft Wiki](https://minecraft.wiki/w/Dungeons_II:Overworld), abgerufen am **2026-10-13** über die MediaWiki-API (670 Seiten, ca. 1,7 MB Markdown). Gedacht als Nachschlagewerk für das Projekt *htmldungeons* (Zahlen, Effekte, Gegner, Orte, Patch-Historie) – nicht als Spielinhalt.

## Lizenz und Namensnennung

- Der Text stammt von den **Mitwirkenden des Minecraft Wiki** und steht unter **[CC BY-NC-SA 3.0](https://creativecommons.org/licenses/by-nc-sa/3.0/)** (Namensnennung, nicht kommerziell, Weitergabe unter gleichen Bedingungen). Die Einzelnachweise (Autorenlisten) stehen in der jeweiligen Versionsgeschichte der Wiki-Seite; die Quell-URL steht über jedem Abschnitt.
- Änderungen: automatische Umwandlung von HTML in Markdown; Bilder, Navigationsleisten, Inhaltsverzeichnisse und Bearbeiten-Links entfernt; leere Tabellenspalten gelöscht; Überschriften um eine Ebene verschoben; Dateinamen-Platzhalter entfernt. Inhaltlich unverändert (englisch).
- Dieses Verzeichnis und alles darin darf daher **nicht kommerziell** und nur unter derselben Lizenz weitergegeben werden. Was in das fertige Spiel einfließt, muss davon getrennt bleiben: dort gelten eigene Texte und Zahlen, siehe `htmldungeons/README.md` (Leitplanken). „Minecraft“, „Mojang“ und alle Spiel-Namen bleiben Marken ihrer Inhaber.
- Das Wiki wird von Freiwilligen gepflegt und enthält Einträge, die auf Leaks, Trailern oder Spieldateien beruhen. Es kann Fehler, Lücken und Spoiler enthalten (z. B. Story-Seiten).

## Dateien

| Datei | Inhalt | Seiten |
|---|---|---|
| [`00-uebersicht.md`](00-uebersicht.md) | Aus den Infoboxen erzeugte Tabellen (Waffen, Sets, Artefakte, Talismane, Verzauberungen, Mobs, Orte, Charaktere, Kosmetik) | – |
| [`01-weapons-melee.md`](01-weapons-melee.md) | Nahkampfwaffen mit Unique-Effekten und kompatiblen Effekten | 60 |
| [`02-weapons-ranged.md`](02-weapons-ranged.md) | Fernkampfwaffen | 22 |
| [`03-armor-sets.md`](03-armor-sets.md) | Rüstungssets | 38 |
| [`04-armor-pieces.md`](04-armor-pieces.md) | Einzelteile | 152 |
| [`05-artifacts.md`](05-artifacts.md) | Artefakte (Cooldown, Seelenkosten, Verhalten) | 40 |
| [`06-talismans.md`](06-talismans.md) | Talismane mit Stufen | 24 |
| [`07-items-other.md`](07-items-other.md) | Verbrauchsgüter, Ressourcen, Sammelobjekte | 13 |
| [`08-enchantments.md`](08-enchantments.md) | Verzauberungen mit Stufen und Fundorten | 29 |
| [`09-mobs-and-bosses.md`](09-mobs-and-bosses.md) | Mobs, Bosse, Begleiter, Händler-NPCs, Statuseffekte | 111 |
| [`10-characters.md`](10-characters.md) | Charaktere | 25 |
| [`11-locations-and-quests.md`](11-locations-and-quests.md) | Gebiete und Orte | 27 |
| [`12-cosmetics.md`](12-cosmetics.md) | Skins, Capes, Pets | 10 |
| [`13-media-events-merch.md`](13-media-events-merch.md) | Videos, ARG, Soundtracks, LEGO-Set, Bücher | 21 |
| [`14-general-mechanics-and-misc.md`](14-general-mechanics-and-misc.md) | Mechanik-Übersichten (Rarität, Schwierigkeit, Effekte, Status, Inventar, Version history, Unused features …) | 98 |

## Neu erzeugen

Die Umwandlung lief mit einem Skript (BeautifulSoup/lxml) über die API-Antworten (`action=parse`); es liegt nicht im Repo. Neuabruf: MediaWiki-API von minecraft.wiki mit ehrlichem User-Agent, Namensraum 10014 („Dungeons II“), höchstens eine Anfrage pro Sekunde.
