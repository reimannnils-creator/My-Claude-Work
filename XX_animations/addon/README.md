# XX Viewer Addon ("ihr entscheidet, was reinkommt")

Teile: verschneite Mini-Tanne, Überraschungsgeschenk (70 % Geschenk, 30 % Knall), Weihnachtsmann-Dorfbewohner
(brav: Diamant, unartig: Kohle; einmal pro Minecraft-Tag) und Weihnachtsmann-Mütze. Teil 4: Geschenkstapel (part4.py, nur Bedrock).

* Eine Quelle für beide Editionen: `gen.py` + `part3.py` + `javagen.py`
  (`python3 gen.py <Ordner mit Vanilla-Vorlagen>`, Vorlagen aus Mojang/bedrock-samples, nicht im Repo).
* Bedrock: `src/` → Release mit dem Skill `minecraft-building` (`release.py`), Ergebnis in `dist/`.
* Java (Fabric, Minecraft 26.4.1): `java/`, braucht JDK 25.
  `./gradlew build` · Spieltests `./gradlew runGameTest` · Screenshots `./gradlew runClientGameTest`
  (ohne Bildschirm: `libegl1 libegl-mesa0` installieren und `SDL_VIDEO_FORCE_EGL=1 xvfb-run -a ./gradlew runClientGameTest`).
