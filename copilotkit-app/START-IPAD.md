# App auf dem iPad starten (GitHub Codespaces)

1. **Key als Secret anlegen (einmalig):** github.com → Profilbild → Settings → Codespaces → Secrets →
   *New secret* → Name `ANTHROPIC_API_KEY`, Wert = dein Anthropic-Key, Repository `My-Claude-Work` auswählen.
2. **Codespace erstellen:** Repo `My-Claude-Work` öffnen, Branch `claude/fervent-sagan-xh7qb9` wählen →
   grüner Button *Code* → Tab *Codespaces* → *Create codespace*. Warten, bis `npm install` fertig ist.
3. **App starten:** Im Terminal unten eingeben: `cd copilotkit-app && npm run dev`
4. **Öffnen:** Tab *Ports* → Port **3000** → Globus-Symbol tippen. Die Chat-App öffnet sich im Safari.

Der Key steht nie im Repo. `.env` wird im Codespace erzeugt und ist per `.gitignore` ausgeschlossen.
