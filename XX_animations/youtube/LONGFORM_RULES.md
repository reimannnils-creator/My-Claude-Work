# Regeln für Longform-Uploads (vom Kanal-Inhaber, 21.11.2026)

Gelten für jedes neue Longform-Video (16:9). Die `UPLOAD.md` einer Folge muss sie erfüllen, bevor hochgeladen wird.

1. **Titel: höchstens 60 Zeichen.**
2. **Der Titel steht in der Beschreibung als ausgeschriebener Satz.** Erste Zeile der Beschreibung = der Titel als vollständiger Satz (Großschreibung am Anfang, Punkt am Ende), nicht nur wiederholt.
3. **Beschreibung nicht zu lang.** Richtwert: höchstens etwa 900 Zeichen inklusive Kapitel. Nur das Nötige: Satz, Kapitel, eine Frage, Hinweis "Unofficial fan animation ...", Hashtags.
4. **Immer `#animation` bzw. `#minecraftanimation`** (Minecraft-Folgen `#minecraftanimation`).
5. **Thumbnail muss gut zum Titel passen** (gleiches Kernwort/gleiche Zahl, gleiche Aussage). Eigene Thumbnails gehen erst, wenn der Kanal telefonisch verifiziert ist (youtube.com/verify); danach `python zernio_upload.py thumbnail --only <Folge>`.
6. **Immer genau 10 passende, gute Tags** (Suchbegriffe, die jemand wirklich eintippt; keine Wiederholungen).

Annahmen (bei Bedarf korrigieren): Das Hashtag steht in der Beschreibung (die ersten Hashtags erscheinen dort über dem Titel, so bleibt der Titel frei für die 60 Zeichen). "Genau 10" gilt für die Tags.

## Vorlage
```
Title:  Hardcore Minecraft: 100 Days as a Stickman        (42 Zeichen)
Description:
  He survives 100 days of Hardcore Minecraft as a stickman.        <- Titel als Satz

  0:00 Intro
  ...Kapitel...

  Which mistake would have killed you first? Tell us in the comments!
  Unofficial fan animation. Minecraft textures (c) Mojang Studios. Not affiliated with Mojang or Microsoft.
  #minecraftanimation #animation #hardcoreminecraft
Tags (10): minecraft hardcore, hardcore minecraft 100 days, minecraft stickman, minecraft animation, funny minecraft, minecraft creeper, ender dragon, minecraft facts, minecraft story, stickman animation
```

## Prüfen
`python3 youtube/check_longform.py episodes/<Folge>` liest `UPLOAD.md` der Folge und meldet Verstöße (ändert nichts). Ob das Thumbnail zum Titel passt, wird von Hand angesehen.
Musik-Credits (z. B. Scott Buckley) gehören ebenfalls in die Beschreibung, siehe `TOOLS_AND_MUSIC.md`: bei Musik mit Credit-Pflicht die Zeile mit einplanen und die 900 Zeichen entsprechend knapp halten.
