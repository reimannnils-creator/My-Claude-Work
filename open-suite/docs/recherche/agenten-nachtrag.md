# Agentenwerkzeuge: Nachtrag zur Verifikation (Codex, OpenCode, Claude Code)

Abrufdatum: 2026-12-19 · Autor: Sonnet A (Recherche)

Zweck: Die in der ersten Rückgabe mit [unverifiziert] markierten Zellen zu Codex und OpenCode wurden nachgeprüft. Status: `[V]` = auf offizieller Seite gelesen, `[S]` = nur Such-Snippet/Release-Notiz/Repo-Seite, `[U]` = weiterhin nicht verifiziert.

## 0. Zugriff in dieser Sitzung (wichtig für Folgearbeit)

- **OpenCode:** opencode.ai ist erreichbar. Die Docs liegen in **zwei Generationen**: `opencode.ai/docs/…` zeigt jetzt die **V2-Doku** (Seiten wie `/docs/permissions/`, `/docs/instructions/`, `/docs/snapshots/`, Index unter `https://opencode.ai/docs/llms.txt`). Alte V1-Seiten (z. B. `/docs/ide.md`) tragen den Hinweis "These are the docs for OpenCode V1". Beide Dateisätze habe ich gelesen und die Versionsunterschiede unten markiert.
- **Codex:** `developers.openai.com/codex/*` ist erreichbar, leitet aber per HTTP 308 auf **`learn.chatgpt.com/docs/…`** um (Beispiele: `/codex/cli` → `/docs/codex/cli`, `/codex/security` → `/docs/security`, `/codex/config-basic` → `/docs/config-file/config-basic`, `/codex/ide` → `/docs/codex/ide`, `/codex/app` → `/docs/app`, `/codex/cloud` → `/docs/cloud`, `/codex/noninteractive` → `/docs/non-interactive-mode`, `/codex/changelog` → `/docs/changelog`). **`learn.chatgpt.com` ist in der Sitzung gesperrt** (Proxy 403). Die Codex-Doku konnte deshalb nicht gelesen werden. Empfehlung: `learn.chatgpt.com` freigeben, dann kann ich alle Codex-Zellen schließen. Die Repo-Dateien `docs/*.md` bei openai/codex sind nur Verweisseiten.
- Versionsstand: **Codex 0.179.0** (Latest, 2026-12-17; 0.180.0-alpha.5/7/8 am 2026-12-18) laut https://github.com/openai/codex/releases [S]. **OpenCode v2.6.4** (Latest, 2026-12-18; davor v2.6.3, v2.6.1) laut https://github.com/anomalyco/opencode/releases [S]. **Claude Code 2.1.353** (2026-12-18) laut https://code.claude.com/docs/en/changelog [V].

## 1. OpenCode: nachverifizierte Zellen

Quelle-Präfix: `https://opencode.ai/docs/` (V2), sofern nicht anders genannt.

| Dimension | Ergebnis | Status | Quelle |
|---|---|---|---|
| Oberflächen | TUI (`opencode`), Mini-Oberfläche (`opencode mini`), Desktop-App (macOS ARM/Intel, Windows x64/ARM64, Linux), **Web-UI** vom selben Server (`opencode pair`, Link 5 min gültig, Passwortschutz, QR zum App-Pairing, optional `--remote` über OpenTunnel/opentunnel.xyz Ende-zu-Ende verschlüsselt), mobile App per QR-Pairing, ACP-Agent (`opencode acp`, z. B. Zed), IDE-Terminal-Integration (VS Code, Cursor; V1-Seite) | V | `/`, `/cli/`, `/cli/web/`, `/cli/acp/`, `/ide.md` (V1) |
| Installation | `curl -fsSL https://opencode.ai/v2/install \| bash`, `brew install anomalyco/tap/opencode-v2`, `npm i -g @opencode/cli`, bun/pnpm/yarn/vite+, `paru -S opencode-beta`, `mise` (≥ 2026.10.9). **Windows-Paketmanager nicht unterstützt**, dafür Standalone-Binärdateien (win x64/arm64) | V | `/` |
| Hintergrunddienst | Ein gemeinsamer Hintergrund-Server pro Benutzerkonto besitzt Sessions, Config, Berechtigungen und Tool-Ausführung. `--standalone` für privaten Server, `--server <url>`. Standardports: 49374 (macOS/Linux/WSL), 28894 (Windows) | V | `/cli/`, `/cli/web/` |
| Projektkontext | `AGENTS.md`: globale Datei `~/.config/opencode/AGENTS.md` plus jede `AGENTS.md` vom Arbeitsordner bis zum Projekt-Root (außerhalb des Home bis Root), Reihenfolge global → nah → fern; Konflikte werden nicht aufgelöst. **Fallback `CLAUDE.md`** (`~/.claude/CLAUDE.md` wenn keine globale AGENTS.md); `AGENTS.md` gewinnt pro Ordner | V | `/instructions/` |
| Plan-Modus | Primär-Agent **Plan**: erkundet/plant ohne normale Projektdateien zu ändern (darf OpenCode-Plan-Dateien schreiben), Shell bleibt berechtigungsgesteuert. Primär-Agent **Build** ist Standard. Wechsel per Tab (README) | V | `/agents/` |
| Eingebaute Agenten | Build (primary), Plan (primary), General (subagent, ohne weitere Subagenten), Explore (subagent, lesend); versteckt: compaction, title, summary. **Kein `scout`-Agent in V2** | V | `/agents/` |
| Subagenten | Markdown-Agenten in `~/.config/opencode/agents/` und `.opencode/agents/`; Frontmatter `description`, `mode` (primary/subagent/all), `model` (`provider/model#variant`), `permissions`; laufen **immer im Hintergrund** in Kind-Sessions mit frischem Kontext; Steuerung per `subagent`-Permission | V | `/agents/` |
| Berechtigungen (V2) | Geordnete Regeln `{action, resource, effect}` mit `allow`/`deny`/`ask`; **letzte passende Regel gewinnt**; ohne Treffer `ask`; Wildcards `*` (inkl. `/`) und `?`. Aktionen: `read`, `edit`, `glob`, `grep`, `shell`, `subagent`, `skill`, `question`, `webfetch`, `websearch`, `generate_image`, `external_directory`, MCP-Tools als `<server>_<tool>`, `execute` (Code Mode). Mehrere Ressourcen: irgendein `deny` verweigert, sonst irgendein `ask` fragt. **V1** nutzt `permission`-Objekt, `bash`, `task` statt `permissions`, `shell`, `subagent` | V | `/permissions/` |
| Richtlinien (Policies) | Getrennt von Permissions: binär, fragen nie, verschärfen nur (z. B. `provider.use` deny für einen Anbieter); auch aus OpenCode Console lieferbar. Keine Plugin-Sandbox | V | `/policies/` |
| Sandboxing | **Keine OS-Sandbox** für Shell dokumentiert; Schutz über Permissions, `external_directory`-Prüfung, Policies. Policies "sandboxen kein Plugin-Code" | V (Abwesenheit auf gelesenen Seiten) | `/policies/` |
| Skills | `SKILL.md` mit Frontmatter (`name`, `description`) in `.opencode/skills/<id>/`; Entdeckung global (`~/.config/opencode/skills`, kompatibel `~/.claude/skills`, `~/.agents/skills`) und projektweit (`.opencode/skills`, `.claude/skills`, `.agents/skills`) vom Arbeitsordner bis zur Wurzel; Tool `skill` lädt bei Bedarf; Suchtiefe max. 6 Ordner | V | `/skills/` |
| MCP | Remote (OAuth Standard) und lokal (stdio, `type: local`, `command`, `--env`); CLI `opencode mcp add/list`, `/mcps` im TUI; Konfiguration `mcp.servers`; `disabled` statt `enabled`; höhere Config ersetzt das ganze Serverobjekt | V | `/mcp-servers/` |
| Hooks | **Kein Hook-System im Claude-Stil**; Erweiterung über **Plugins** (`plugins` in Config, `.opencode/plugins/*.ts|js`, Pakete, `-id` zum Deaktivieren); Plugin-Schnittstellen Server/TUI/GUI/RPC | V | `/plugins/`, llms.txt (Build/Plugins) |
| Eigene Befehle | `.opencode/commands/*.md` → `/name`, `$ARGUMENTS`, Frontmatter `agent`, `model`, `subagent`; JSON unter `commands` | V | `/commands/` |
| Undo/Rewind | **Snapshots**: `/undo` stellt Dateien und Konversation zurück, Prompt kommt ins Eingabefeld; `/redo` bricht ab; Tastenkürzel `<leader>u`/`<leader>r`; auch **Revert** pro Nachricht. Best-effort pro Modellschritt, "für Wichtiges Git benutzen" | V | `/snapshots/` |
| Kompaktierung | Automatisch nahe Kontextgrenze: Zusammenfassung des Gesprächs plus ca. **15.000 Token** jüngster Verlauf; `buffer` hält Kontext frei | V | `/compaction/` |
| Wiederaufnahme | `opencode run --continue`, `--session ses_…`; `opencode session list`; Ctrl+O Sessions/Projekte; Sessions im Hintergrunddienst | V | `/cli/commands/`, `/cli/tui/` |
| Git/Worktrees | Gleiche Repository-Verzeichnisse inkl. Worktrees gehören zu einem Projekt; im TUI Worktrees pro Projekt auflisten und mit Ctrl+N anlegen; Config `worktree` (Elternordner); Sessions können in neuen Worktree verschoben werden. Commits/PRs über Shell/Agent (kein eigenes Git-UI belegt); **GitHub-Integration** (V1-Seite `/docs/github`, Action) [S] | V (Worktrees), S (GitHub) | `/cli/tui/`, `/config/`, V1 `/github.md` |
| Diffs/Review | Kein dediziertes Review-UI gelesen; Reviewer als Subagent-Beispiel in der Doku | U | – |
| Modelle | `/models` (Liste aus models.dev, Provider-Integrationen, Config); Auswahl pro Session; `model: provider/model#variant` (Varianten für Reasoning-Aufwand/Token-Budget); `opencode run --model …`; Agenten/Commands können Modell überschreiben. Provider-Anzahl "200+" laut Homepage-Snippet; Doku nennt keine feste Zahl [S] | V | `/models/` |
| Kosten/Kontext | `streamUsage` (Token-Nutzung im Stream), Console-Budgets/Usage-Export (Enterprise); **Live-Kostenanzeige im TUI nicht auf gelesenen Seiten belegt** | U | `/config/`, `/console/` |
| Browsersteuerung | **Kein eingebauter Browser-Agent**; Web-Suche (Exa, Firecrawl, Parallel, Tavily, TinyFish, optional claude-agent/Perplexity) und `webfetch`; Browser nur über MCP | V | `/websearch/`, `/tools/` |
| Tools | `read` (2000 Zeilen/50 KiB je Seite; PNG/JPEG/GIF/WebP/PDF bis 20 MiB an das Modell), `glob`, `grep`, `edit/write/patch`, `shell`, `webfetch`, `websearch`, `skill`, `subagent`, `question`, `generate_image`, LSP | V | `/tools/`, `/lsp.md` (V1) |
| TUI | `@` Dateien (mit Zeilenbereich `@file#20-45`), `!` Shell-Modus, `/btw` Seitenfrage, Ctrl+P Befehlspalette, Shift+Enter Zeilenumbruch, Enter steuert laufende Session, Ctrl+X dann Enter reiht ein | V | `/cli/tui/` |
| Headless/SDK | `opencode run` (`--format json`, `--file`, `--agent`, `--auto`, `--archived`, `--standalone`), JS-Client, SDK (Cloudflare Durable Object möglich), HTTP-Server-API; GitHub-Actions-Beispiel | V | `/cli/commands/`, `/build/sdk/` |
| Enterprise | Console-Workspaces, Mitglieder, SSO, SCIM, Budgets, Policies, Windows-Registry-Richtlinien (`HKLM\SOFTWARE\Policies\opencode`) | V | `/enterprise/`, llms.txt |

## 2. Codex: Stand der Verifikation

| Dimension | Stand | Status | Quelle |
|---|---|---|---|
| Version | 0.179.0 Latest (2026-12-17) | S | github.com/openai/codex/releases |
| Oberflächen | CLI, IDE-Extension (VS Code, Cursor, Windsurf), Desktop-App (`codex app`), Codex Web (chatgpt.com/codex); macOS (ARM/x64), Linux (x64/arm64, musl), Windows (PowerShell-Installer); Login per ChatGPT-Plan oder API-Key | S | github.com/openai/codex (README) |
| Freigaben | Release-Notiz 0.179.0: "Wiederholung eines sandboxed Befehls außerhalb der Sandbox erfordert eigene Freigabe/frische Zustimmung". Flags `--sandbox`, `--ask-for-approval`, `--dangerously-bypass-approvals-and-sandbox` aus Such-Snippet der offiziellen Seite; `on-request` und `never` belegt, `untrusted` laut offizieller Seite veraltet | S | Release-Notiz, Such-Snippet zu `agent-approvals-security` |
| Sandbox | Modi `read-only`, `workspace-write`, `danger-full-access` (Snippets); Release-Notiz 0.179.0: "Read-only-Beschränkungen bleiben bei Symlink-Zugriff erhalten", **"ungenutzte Landlock-Dateisystemdurchsetzung aus der Linux-Sandbox entfernt"** (Landlock gehörte also zeitweise dazu, jetzt nicht mehr). macOS Seatbelt und Windows-Sandbox-Stufen nur aus Drittquellen | S/U | Release-Notiz; Drittquellen |
| Skills | 0.179.0: `skills.list` kann Host-Skills ohne lokale Pfade entdecken; Skill-Tool-Deferral und Beschreibungslänge pro Modell konfigurierbar; Skill-Hinweis `$openai-docs` | S | Release-Notiz |
| Wiederaufnahme | 0.179.0: Wiederverbinden zu Cloud-Threads ohne doppelte/unvollständige Antworten; Reparatur unterbrochener Thread-Archive. `codex resume` und `codex exec` (nicht-interaktiv) existieren laut Repo-Doku-Dateinamen/Snippets | S | Release-Notiz, Repo `docs/exec.md` |
| MCP | Client plus `codex mcp-server` (Codex als MCP-Server über stdio) | S | Such-Snippet zu `cli/reference` |
| AGENTS.md | Doku verweist auf Seite "AGENTS.md" (nicht lesbar); Drittquelle: global in Codex-Home + Git-Root bis Arbeitsordner, 32-KiB-Grenze | U | – |
| Plan-Modus, Hooks, Worktrees, Kosten-/Kontextanzeige, Browser, Subagenten, Modellwechsel | In den lesbaren Quellen **nicht belegt** (Release-Notiz 0.179.0 erwähnt Hooks, Plan-Modus und Worktrees ausdrücklich nicht) | U | – |

Hinweis: Eine Behauptung wie "Codex hat keine Hooks" ist damit **nicht** belegt; sie ist nur unverifiziert.

## 3. Claude Code: Ergänzungen zur ersten Rückgabe (alle V)

- Version 2.1.353 (2026-12-18), Quelle https://code.claude.com/docs/en/changelog.
- Modelle laut `model-config`: Aliase `default`, `best`, `opus`, `sonnet`, `haiku`, `fable`, `opusplan`; Effort `low/medium/high/xhigh/max`; 1M-Kontext bei Fable, Sonnet 5+, Haiku 5.5, Opus 4.7+; sonst 200K.
- Checkpoints: ein Checkpoint je Prompt, letzte 100 behalten, Aufbewahrung ca. 30 Tage (`cleanupPeriodDays`); `/rewind` (Alias `/undo`) oder Esc-Esc; nicht erfasst: Bash-Änderungen an unverfolgten Dateien, Subagent-Edits, Symlinks/Hardlinks; **kein Ersatz für Git** (https://code.claude.com/docs/en/checkpointing).
- Hooks: 34 Ereignisse; Handler `command`, `http`, `mcp_tool`, `prompt`, `agent` (experimentell) (https://code.claude.com/docs/en/hooks).
- Berechtigungsmodi: `default` (`manual`), `acceptEdits`, `plan`, `auto`, `dontAsk`, `bypassPermissions` (https://code.claude.com/docs/en/permission-modes).
- Worktrees: `--worktree`/`-w`, Basis `worktree.baseRef` (`fresh` oder `head`), `--worktree "#1234"` für PR, `.worktreeinclude` (https://code.claude.com/docs/en/worktrees).
- Chrome-Integration nur mit direktem Anthropic-Plan (nicht per API-Key/Drittanbieter) (https://code.claude.com/docs/en/chrome).

## 4. Konsequenzen für OpenHarness (zusätzlich zur ersten Liste)

1. **Zwei Konfigurationsgenerationen vermeiden:** OpenCode V1→V2 hat Schlüssel umbenannt (`permission`→`permissions`, `bash`→`shell`, `task`→`subagent`). OpenHarness sollte ein versioniertes Config-Schema mit Migrationsbefehl haben.
2. **Regelmodell übernehmen:** geordnete Regeln, letzte Übereinstimmung gewinnt, Standard `ask`, mehrere Ressourcen: `deny` > `ask` > `allow` (OpenCode V2). Zusätzlich Claude-Codes Regel "Deny gilt in jedem Modus".
3. **Policies getrennt von Permissions:** binäre, nie fragende, nur verschärfende Schicht für Organisationen (OpenCode Policies).
4. **Hintergrunddienst + dünne Clients:** ein Server pro Benutzer, TUI/Web/Desktop/ACP als Clients (OpenCode); passt zu OpenHarness Web+Desktop.
5. **Pairing-Muster für Web:** einmal nutzbare, 5 Minuten gültige Links und QR (OpenCode `opencode pair`).
6. **Snapshots als Pflicht:** `/undo` stellt Datei- und Konversationszustand gemeinsam her und legt den Prompt zurück ins Eingabefeld.
7. **Skills-Kompatibilität:** `.claude/skills`, `.agents/skills` und `.opencode/skills` lesen.
8. **Kontext-Kompaktierung mit festem Sicherheitsrand:** Zusammenfassung plus letzte ~15k Token (OpenCode) bzw. selektives "Zusammenfassen ab hier" (Claude Code).
9. **Sandbox ehrlich benennen:** Claude Code nennt Bash-Sandbox "keine Sicherheitsgrenze"; Codex hat Landlock aus Linux entfernt (Release 0.179.0); OpenCode hat keine. OpenHarness sollte pro Plattform den tatsächlichen Schutz anzeigen.
10. **Web-Suche als eigenes Tool mit Anbieterwahl** (OpenCode: fünf Anbieter, Zustimmung beim ersten Mal).

## 5. Offene Punkte

- `learn.chatgpt.com` freigeben, um Codex-Plan-Modus, Hooks, Subagenten, AGENTS.md-Details, Sandbox-Plattformdetails und Kostenanzeige zu schließen.
- OpenCode: Live-Kostenanzeige im TUI, eingebautes Diff-/Review-Verhalten, genaue Providerzahl.
- Alle Quellen wurden am 2026-12-19 abgerufen. Release-Stände ändern sich täglich.
