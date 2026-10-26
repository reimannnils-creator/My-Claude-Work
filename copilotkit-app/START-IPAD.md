# App auf dem iPad starten (GitHub Codespaces)

1. **Key:** Ist als Test-Key fest im Setup-Skript (`.devcontainer/setup.sh`) eingebaut, nichts zu tun.
   (Optional: ein Codespaces-Secret `ANTHROPIC_API_KEY` hat Vorrang.)
2. **Codespace erstellen:** Repo `My-Claude-Work` öffnen, Branch `claude/fervent-sagan-xh7qb9` wählen →
   grüner Button *Code* → Tab *Codespaces* → *Create codespace*. Warten, bis `npm install` fertig ist.
3. **App starten:** Im Terminal unten eingeben: `cd copilotkit-app && npm run dev`
4. **Öffnen:** Tab *Ports* → Port **3000** → Globus-Symbol tippen. Die Chat-App öffnet sich im Safari.

Achtung: Der Test-Key steht im Klartext im privaten Repo. Nicht öffentlich machen; nach dem Test ersetzen.
