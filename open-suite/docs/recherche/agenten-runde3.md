# Recherche Runde 3 - Agent A (Stand 20.12.2026)

Quellen: code.claude.com/docs/en/changelog (CC), code.claude.com/docs/en/desktop (CCD), .../interactive-mode, .../overview; learn.chatgpt.com/docs/changelog (CX, vormals developers.openai.com/codex/changelog); opencode.ai/changelog (OC), opencode.ai/docs/{,tui,agents,themes}, opencode.ai/zen; Grok Build nur WebSearch-Treffer (x.ai/cli, x.ai/news/grok-build-cli; Seiten selbst nicht abrufbar, siehe Luecken).

## 1. Claude Code (Jun-Dez 2026)
| Funktion | Produkt | Neu seit | Quelle |
|---|---|---|---|
| Claude Sonnet 5 Standardmodell (1M Kontext) | CC | 30.06. (2.1.197) | CC changelog |
| Claude Opus 5, Fast-Mode, Subagent-Tiefe 3 | CC | 24.07. (2.1.219) | CC changelog |
| Fable 5.1 / 5.2, Haiku 5.5 (1M) | CC | 01.09. / 09.11. / 07.10. | CC changelog |
| Auto-Modus (Klassifikator) + /auto-mode-setup, Auto-Tab in /permissions, ctrl+x y/o erlaubt Geblocktes | CC | Jun-Dez (2.1.193, .246, .304, .347) | CC changelog |
| Permission-Modus "default" heisst jetzt "Manual", Footer-Badge pause-Symbol | CC | 03.07. (2.1.200/.203) | CC changelog |
| Permission-Prompts mit Zaehler "2 of 5"; Regeln Tool(param:value); permissions.denyInsteadOfPrompting | CC | 30.09. / 15.06. / 06.11. | CC changelog |
| Sandbox: allowRead, credentials mask, network.strictAllowlist, allowLocalPorts, allowNewRepositories, Linux system bwrap | CC | Jun-Dez | CC changelog |
| Subagents: Hintergrund Standard, @-Mention von Sessions, /fork = Hintergrund-Session, /subtask, Limit 64 default, effort-Parameter | CC | 01.07.-16.12. | CC changelog |
| Agent view `claude agents` (Mehrfach-Sessions auf einem Schirm, Ctrl+F Suche, n:-Filter, attach/logs/stop/respawn) | CC | 11.05., ausgebaut Okt | CC changelog |
| /goal (laufen bis Bedingung erfuellt), /loop, /tasks listet Scheduled/Loops/Goal/Forks | CC | 11.05. / 07.03. / 19.11. | CC changelog |
| Workflows (/workflows, Resume mit p, einzelne Agenten stoppen), Code Mode (JS ruft Tools) | CC | Jul / 12.11. | CC changelog |
| Mods (Plugins aendern UI/Verhalten: Panes, Statusline, Toasts, virtualText, $.ui.render, easel-Chart-Mod) | CC | 01.10. (2.1.287), 20.11., 30.11. | CC changelog |
| Skills: MCP-Skills `server:skill`, "Run in background", effort-Frontmatter, /skill-doctor, Skills-GA aus MCP | CC | Mar-Dez | CC changelog |
| Plugins: /plugin Marketplace-Suche, Built-in-Tab, Install per Git-URL, plugin eval/validate, engines-Feld | CC | 10.06.-18.12. | CC changelog |
| Hooks: PreModelSwitch/PostModelSwitch, Interrupt, PreSkillShellCommand, DirectoryAdded, PermissionDenied, mcp_tool-Hooks, attachments in UserPromptSubmit | CC | Apr-Dez | CC changelog |
| Rewind/Checkpoints: /rewind ueber /clear, "Summarize up to here", /undo-Alias | CC | 24.06. / 13.05. | CC changelog |
| Plan-Modus /plan <text>; Ultraplan entfernt 04.08. | CC | 10.03. / 04.08. | CC changelog |
| Remote Control, Remote-Session Fast-Mode, Cloud-Sessions, Cloud Scheduled Tasks (ex Routines), `claude --cloud`, --teleport, /desktop | CC | Sep-Dez | CC overview, changelog |
| Fullscreen-Renderer, /diff Vollbild + Tabs je Repo, /focus, /tui, Mausunterstuetzung, Bild-Thumbnails (Ghostty/kitty), screen-reader mode | CC | 15.04.-18.12. | CC changelog |
| /code-review (--stack, --max-findings, REVIEW.md, Level Quick/Standard/Deep), /verify, /ultrareview | CC | Apr-Dez | CC changelog |
| /usage (Spend-Balken, Loops), /cost Cache-Miss-Ursachen, /doctor als Checkup, Prompt-Suggestions | CC | Apr-Nov | CC changelog |
| Claude Tag (Slack @Claude -> PR), Chrome GA, Channels (Telegram/Discord) | CC | 01.07. / Mai | CC overview, changelog |

### Claude Desktop (Code-Tab) - UI (CCD, Dez 2026)
Seitenleiste mit Sessions (Gruppieren/Sortieren, "+ New", Archiv), Titelleiste mit Button "Session rail" ein/aus (Karten: Environment, Changes mit "+12 -1", Context, Background tasks). Panes (Chat, Diff, Browser, Terminal, Files, Plan, Tasks, Subagent) per Drag verschiebbar/teilbar/auslagerbar. Prompt-Box zentriert, darunter eine Zeile: Umgebung (Local/SSH/WSL/Cloud), Projektordner, Worktree-Schalter, Permission-Modus, Modell, Kontext-Meter; "+" fuer Anhaenge/Slash/Connectors/Plugins; grauer Vorschlagstext (Tab uebernimmt). Diff: Zeilen-Kommentar per "+", Cmd+Enter sendet alle; Code-Review-Karte mit "Fix this one"/"Apply fixes"; PR-Karte mit CI-Status, Auto-fix, Merge when ready. Freigabe-Karten: Allow once / Allow for this session / Always allow / Deny; Computer-Use-Zugriffsstufen View only/Click only/Full. Ansichten Normal/Thinking/Verbose (Ctrl+O). Kuerzel: Cmd+N neu, Cmd+Shift+D Diff, Cmd+Shift+B Browser, Ctrl+` Terminal, Cmd+; Side-Chat, Cmd+Shift+M Modus, Cmd+Shift+I Modell, Cmd+Shift+E Effort, Cmd+/ alle.
Terminal-CLI: Esc stoppt, Ctrl+C unterbricht, Tab nimmt Vorschlag, Ctrl+O Transcript, ctrl+x Praefix fuer Aktionen (ctrl+x d/o/y).

## 2. OpenAI Codex (sichtbar: nur Dez 2026; Jun-Nov nicht abrufbar)
| Funktion | Produkt | Neu seit | Quelle |
|---|---|---|---|
| GPT-6.3 Astra Standard (auch Bedrock/Vertex) | CLI | 11./15.12. (0.177.3/0.178.0) | CX changelog |
| /goal, /persistent, Tab-to-steer | CLI | 15.12. | CX changelog |
| Custom Statusline (Layouts, Badges, Spacer, maxLines), MCP-Footer | CLI | Dez (0.178) | CX changelog |
| /status tabbiert: Nutzung, Limits, Berechtigungen, Monatsausgaben mit Warnung 70/85% | CLI | 04./15.12. | CX changelog |
| Agent Command Center (lokale + Cloud-Tasks, andockbare Liste `features.tui_workspace`) | CLI | 04.12. (0.174.0) | CX changelog |
| `codex --cloud`, `resume --cloud`, `exec --cloud` mit JSON-Streaming | CLI/Cloud | 04./09.12. | CX changelog |
| /diff neben dem Chat, worktree-weites /diff, Markdown-Bildvorschau | CLI | 04./09.12. | CX changelog |
| Sidebars: Ctrl+X o blendet beide aus, Dateien aus Sidebar oeffnen, Maus Sidebar ein/aus, Vim-Zaehler/Kopiermodus | CLI | 11./17.12. | CX changelog |
| Plugins mit Hooks in plugin.json, /plugins-Suche in Cloud | CLI | 09./11.12. | CX changelog |
| Separate Freigabe fuer ungesandboxte Retries; Auto-Review zeigt letzte geblockte Aktion | CLI/App | 17.12. / 08.12. | CX changelog |
| App 26.1209: alle Projekte einklappen, Recents im Code Review, Testdateien eingeklappt, URL ueber Auswahl einfuegen = Link | App | 10.12. | CX changelog |
| App 26.1204: Suggested-Replacement-Zeilen in PR-Kommentaren, SSH-Dateien "Download a copy", Admin-Sperre lokaler Sessions, Desktop-Pets | App | 08.12. | CX changelog |
| ChatGPT-Mac "Skydive" (Mac per Sprache/Text steuern); Chat+Work vereint | App | 14.12. | CX changelog |
UI-Eindruck CLI (aus Changelog-Elementen abgeleitet): Vollbild-TUI mit Transcript mittig (max_conversation_width), seitliche Sidebars (Tasks/Dateien), Composer mit Rahmen, anpassbare Statuszeile, Panes mit Shortcut-Hinweisen und ziehbarem Teiler. App: Projekte-Seitenleiste, Threads, Code-Review-Ansicht, eingebauter Browser.

## 3. OpenCode (OC, 04.-20.12.2026, v2.4.5-2.6.6)
| Funktion | Produkt | Neu seit | Quelle |
|---|---|---|---|
| Desktop + Web neu auf "Rune" statt Electron; Tabs oben/seitlich, Tabs als Fenster abreissen, Cmd/Ctrl+Shift+T stellt zurueck | Desktop/Web | 17.12. (2.6.0) | OC changelog |
| Sessions-Sidebar (Tab/gruppiert/zuletzt), Home (Alt+Home / Cmd+B), Hover-Projekt startet Session | Desktop | 17.-19.12. | OC changelog |
| Einheitlicher Modell-Picker (Favoriten, Zuletzt, Katalog, Effort daneben) | Desktop | 18.12. | OC changelog |
| Neue Frage-UI (Klick, Zifferntasten, Freitext) | Desktop | 04.12./17.12. | OC changelog |
| Review-Panel, Markdown/HTML-Vorschau vollbreit, Media-Panel | Desktop | 17.-20.12. | OC changelog |
| GUI-Plugins (TSX, Widgets), eigene Desktop-Theme-JSON | Desktop | 17.-18.12. | OC changelog |
| Automations (Timer, "Run now") | Desktop/TUI | 04.12./17.12. | OC changelog |
| Bild-@Pills fuer Anhaenge, `@` listet Anhaenge, Alt+Klick Mention | Desktop | 08.12. | OC changelog |
| Subagenten 2 Ebenen, Sessions schreiben sich gegenseitig, Cache-Hit-Statistik live in TUI | Core/TUI | 17.12. | OC changelog |
| MCP exponiert Skills, Remote-MCP Pool, MCP Apps | Core | 09.-17.12. | OC changelog |
| Rebindable Send/Newline (Mod+Enter) | TUI | 19.12. | OC changelog |
| Zen: "OpenCode Models" Pay-per-token, 40 Modelle, Regionen/Training waehlbar; OpenCode Go 10 USD/Monat | Zen | n/a | opencode.ai/zen, /docs |
TUI (opencode.ai/docs/tui): Composer unten, Footer-Indikatoren, Dialoge fuer Modell/Agent/Session, Tabs, Home mit Release-Highlights; Befehle /new /sessions /models /agents /undo /redo /editor /btw; Ctrl+P Palette, Leader Ctrl+X (m Modell, a Agent, n neu, l Sessions, u/r Undo/Redo, e Editor, w Tab zu), Shift+Tab Agent wechseln, F2 Modell, `@file#20-45`, `!` Shell-Modus, Enter steuert laufende Session, Ctrl+X Enter queued. Agents: build/plan (primary), general/explore (subagent), Markdown-Dateien in .opencode/agents. Themes: >30 eingebaut (tokyonight, catppuccin, gruvbox, nord, vercel, cursor ...), Token-Baum text/background/border/diff/syntax/markdown, `background.raised` fuer Panels/Dialoge/Toasts, Zustaende hovered/focused/pressed/selected. Share: Seite nicht abrufbar.

## 4. Grok Build (nur funktional, Sekundaerquellen)
Terminal-Agent, Beta ab ca. Mai 2026 (Bloomberg 14.05.2026); fullscreen TUI, headless `-p`, ACP; parallele Subagents (eigene Worktrees); Plan-Modus; AGENTS.md, Plugins, Hooks, Skills, MCP. Quelle: WebSearch-Treffer zu x.ai/news/grok-build-cli, x.ai/cli (Seiten selbst nicht abrufbar; Modellversion/Preis widerspruechlich in Presse). UI nicht belegt.

## 5. Fuer OpenHarness uebernehmen
P1
- Sitzungsleiste links (gruppier-/sortierbar, Archiv, "+ Neu") plus rechte "Session rail" mit Karten Umgebung/Aenderungen (+12 -1)/Kontext/Hintergrundaufgaben (CCD).
- Eingabeleiste eckig, zentriert; darunter eine Zeile: Umgebung, Ordner, Worktree-Schalter, Berechtigungsmodus, Modell, Kontext-Meter; "+" fuer Anhaenge/Befehle (CCD, CX).
- Permission-Modi Manual / Edits / Plan / Auto / Bypass mit Footer-Badge; Freigabekarte "Einmal / Sitzung / Immer / Ablehnen" und Zaehler "2 von 5" (CCD, CC 2.1.286).
- Diff-Pane mit Zeilenkommentaren (+), Sammel-Senden per Cmd+Enter, Review-Karte "Beheben/Alle anwenden" (CCD).
- Pane-System: Chat/Diff/Browser/Terminal/Dateien/Plan/Aufgaben ziehbar, teilbar, ausloesbar (CCD, OC Tabs).
- Command-Palette Ctrl/Cmd+P plus Slash-Menue mit Filter; Leader-Taste (OC TUI).
- Anhaenge als @-Pills im Prompt, @Datei#Zeilen (OC 2.4.6, TUI).
- Statuszeile frei konfigurierbar (CX 0.178, CC statusline).
- Undo/Redo bzw. Rewind als Checkpoint-Leiste (CC /rewind, OC /undo).
P2
- Agent-Uebersicht fuer mehrere parallele Sessions mit Filter (CC agents view, CX Command Center).
- Seitenchat /btw ohne Hauptverlauf (CCD Cmd+;, OC /btw).
- Ansichtsmodi Normal/Thinking/Verbose (CCD).
- Themes als JSON mit Token-Baum, background.raised fuer Dialoge/Toasts (OC).
- /goal bis Bedingung erreicht; Scheduled Tasks mit "Jetzt ausfuehren" (CC, OC).
- Skills/Plugins mit Marktplatz-Suche; MCP-Skills (CC, OC).
- Modell-Picker: Favoriten/Zuletzt/Katalog, Effort daneben (OC 2.6.4, CCD Cmd+Shift+E).
- Tabs abreissbar, Wiederherstellen geschlossener Tabs (OC).

## 6. UI-Muster (konkret)
- Dreispalter: schmale Sessionliste links, grosse Konversation mittig mit begrenzter Textbreite (max_conversation_width), optionale rechte Rail mit Karten; Panes statt Modals.
- Prompt-Box: ruhiger Kasten, kein Gradient, Platzhalter als grauer Vorschlag (Tab/Pfeil rechts); Steuerzeile darunter als kleine Dropdown-"Pills".
- Tool-Aufrufe standardmaessig eingeklappt (Normal), Details per Ctrl+O; Live-Zeitzaehler an Tool-Zeilen.
- Freigaben als Inline-Karten im Verlauf, nicht als Modal; vier feste Buttons; Tastenkuerzel (ctrl+x y/d/o).
- Diff mit Zeilenzaehlern "+12 -1" als Einstieg; Dateien nach Gruppen; Testdateien eingeklappt (CX 26.1209).
- Footer: Modus-Badge, Kontext-Meter, Kosten/Limits (/status Warnung 70/85%).
- OC-Themes: Farbrollen statt Hex (accent/interactive/neutral, Stufen 100-900) - gut fuer Anpassung ans eigene Farbschema.

## 7. Luecken (ehrlich)
- grok.com / docs.grok.com nicht erreichbar (nicht freigegeben), Grok-Build-Seiten nicht gelesen.
- Codex-Changelog Jun-Nov 2026 nicht abgerufen (nur Dez + PR-Liste ohne Datum); Codex-App-Doku (learn.chatgpt.com/docs/codex/*) lieferte 404.
- Claude-Changelog: nicht gelesen: 08.-15.07. Teilbereiche, 15.-30.09. (Offset 900000+), 09.-14.10. Unterbereiche, 01.-09.12. nur teilweise; Jan-Mai ausserhalb 6 Monate.
- opencode.ai/docs/share 404; Share und Zen-Details nur aus /zen.
- Apple/Creator-Studio nicht Teil dieses Auftrags.

---
# ANHANG (Nachlieferung Lückenschluss, Stand 20.12.2026)

## A. Claude Code, UI-Änderungen 17.09.-09.10. und 12.-23.11. (Quelle: code.claude.com/docs/en/changelog)
| Detail | Version/Datum |
|---|---|
| Send-now-Taste (ctrl+enter / ctrl+x ctrl+s); gesendete/queued Nachrichten grau bis Empfang; Queue über dem Spinner | 2.1.275 (17.09.), 2.1.281 (23.09.) |
| Footer-Pill für Artefakte `⧉ name` / `⧉ N` öffnet /artifacts | 2.1.281 (23.09.) |
| Fullscreen-Listen: Hover tönt die Zeile statt zweitem ❯-Zeiger; Scrollbars in /skills /mcp /plugin /diff; Listenzeilen "Statusicon + Name zuerst", Skills mit ✔/◯ | 2.1.280/.281 (22./23.09.) |
| Hintergrund-Workflow-Zeile unter dem Prompt: Name, Fortschrittsbalken, Zeit, Tokens | 2.1.281 |
| Agent-Map-Pill zählt laufende Agenten, wird bei Fehler rot | 2.1.275 |
| `maxProseWidth` begrenzt Textbreite (Tabellen/Code voll breit) | 2.1.282 (24.09.) |
| Auswahllisten `/` und `@`: gewählte Zeile beginnt mit ❯ | 2.1.290 (05.10.) |
| Auto-Modus: Tool ohne Prüfergebnis als gedimmte Zeile "Not run" statt rotem Fehler | 2.1.296 (09.10.) |
| Fullscreen: Hover-Links unterstrichen; Toasts erscheinen auch bei offenem /diff | 2.1.296 |
| Berechtigungsprompts: Pfeiltasten stoppen bei "No" (kein Wrap auf Yes); Kartenzähler "2 of 5"; Fragen listen Yes zuerst, Default No | 2.1.327/.331 (Nov), 2.1.286 (30.09.) |
| /status, /model, /effort passen in schmale Terminals; /config-Suche nach Name | 2.1.328/.330 (19./20.11.) |
| VS Code: Accept/Reject-Buttons je Änderung im Diff-Tab, Kontextanzeige, Agent-Map, Memory-Dialog | 2.1.275-.331 |
| Fenster-Stufen: "Jump to bottom"-Button mit "3 new messages", dünne Kopfzeile mit letztem gescrolltem Prompt | docs/fullscreen |

## B. Claude Code, nachbaubare UI-Details (Quellen: docs/en/permission-modes, /fullscreen, /statusline, /desktop)
- **Footer-Modusanzeige (CLI):** `⏸ manual mode on` (grau), `⏵⏵ accept edits on`, `⏸ plan mode on`, `⏵⏵ auto mode on`, `⏵⏵ don't ask on`, `⏵⏵ bypass permissions on`. Shift+Tab zyklisch default > acceptEdits > plan (bypass/auto nur wenn aktiviert). Farben für die übrigen Modi nennt die Doku nicht.
- **Freigabekarte Bash:** Optionen "Yes", zusätzlich "Yes, and switch to auto mode" (ab 2.1.247). Plan-Freigabe: "Yes, and use auto mode" / "Yes, manually approve edits" / "No, keep planning". Auto-Countdown: nach 3 Blockierungen in Folge 2 Minuten Zeit; Hoch/Runter hält offen. Desktop-Karte: Allow once / Allow for this session (max. 24 h) / Always allow / Deny (docs/desktop).
- **Statuszeile:** eigene Zeile über den eingebauten Footer-Badges; per Skript mit JSON gefüttert. Felder: `cwd`, `workspace.project_dir/added_dirs/git_worktree`, `cost.total_cost_usd/total_duration_ms/total_api_duration_ms`, `context_window.used_percentage/remaining_percentage/current_usage/context_window_size`, `fast_mode`, `thinking.enabled`, `prompt_cache` (hit_ratio, warm, ttl), `session_id/session_name`, `version`, `output_style.name`, `vim.mode`, `agent.name`, `pr.review_state` (approved/pending/changes_requested/draft), `worktree.*`, `rate_limits`. Eigene Statuszeile blendet Hinweise wie `? for shortcuts` aus (docs/statusline). Footer-Links per `footerLinksRegexes`.
- **Hinweisleiste:** Footer zeigt `? for shortcuts`; Select-Menüs zeigen Tastenhinweise (an keybindings.json gebunden), `↑ N more`/`↓ N more` als klickbare Randzeilen, Scrollbar mit ↑↓-Pfeilen (2.1.286).
- **Leerzustand Eingabe:** grauer Vorschlagstext (Tab/Pfeil-rechts übernimmt) im Desktop; Startbanner mit Maskottchen "Clawd" und einzeiliger Modellwarnung darunter (2.1.282, 2.1.295).
- **Fullscreen-Verhalten:** Eingabe fest unten; Transcript scrollt; Ctrl+O Transcript-Modus (less-artig: / n N j k g G { } Ctrl+u/d), `[` in Scrollback, `v` im Editor; /focus zeigt nur letzten Prompt + einzeilige Tool-Zusammenfassung mit Diffstat + Endantwort; /diff als Panel neben der Unterhaltung; Klick auf eingeklapptes Tool-Ergebnis klappt auf; Auswahl kopiert beim Loslassen.
- **Diff-Farben:** Doku nennt für Claude Code keine konkreten Farbwerte (nicht belegt). Belegt nur: "+12 -1"-Zähler als Einstieg, Zeilenkommentare per "+" am Zeilennummernrand.
- **Tab/Pane (Desktop):** Panes (Chat, Diff, Browser, Terminal, Files, Plan, Tasks, Subagent) ziehbar, größenveränderbar, ausloesbar, minimierbar; Cmd+\ schließt Fokus-Pane; Option/Alt-Klick in Seitenleiste = Split, Cmd/Ctrl-Klick = neues Fenster; Cmd+Ctrl+W löst Split.

## C. Codex (Quelle: learn.chatgpt.com/docs/changelog + WebSearch-Zusammenfassung; Nov-Daten nur aus Suchtreffer, nicht aus Changelog-Text selbst bestätigt)
| Funktion | Produkt | Datum |
|---|---|---|
| Mehrere Side-Chat-Tabs im opt-in Terminal-Workspace; eigene Modell-Provider im Terminal editierbar | CLI 0.169.0 | 13.11. |
| Echtzeit-Sprachanrufe per WebRTC in der TUI | CLI 0.170.0 | 18.11. |
| GPT-6.2 Sol/Astra im Katalog (Sol Standard); `codex exec --remote` | CLI 0.171.0 | 20.11. |
| Thread-Links aus Suche/Transcript öffnen gespeicherte Chats und verschachtelte Agenten; Pro-Tool-Approval-Reviewer in config.toml; Bedrock-Runtime-Anmeldung | CLI 0.172.0 | 24.11. |
| ZIP-Dateien im Dateibetrachter durchsuchbar | App 26.1117 | 19.11. |
| TUI: Workspace-Teiler mit Resize-Cursor, Turn-Details standardmäßig eingeklappt, Maussteuerung Sidebar ein/aus, Shortcut-Hinweise je fokussiertem Pane, Command-Center-Shortcuts, Composer-Rahmen auch ohne bekannten Terminalhintergrund, Multiline-Paste behält Zeilenumbrüche | CLI 0.174.0 (04.12.) |
| App 26.1201: Terminal behält Scrollposition; Spellcheck-Schalter; "Allow for this site" | App | 04.12. |
| App 26.1204: Suggested-Replacement in PR-Kommentaren; Review zeigt zuletzt blockierte Aktion | App | 08.12. |
Offen: Juni-Oktober konnte im Changelog nicht abgerufen werden (Seite zeigt nur Dezember-Abschnitte; Suche lieferte nur November).

## D. OpenCode (Quellen: opencode.ai/docs/keybinds, /commands, /themes, /tui, opencode.ai)
- **Startseite opencode.ai:** Überschrift "The open source coding agent", Unterzeile "Start with free models or bring any of 200+ providers", Installationsblock (curl/npm/bun/brew/paru, Kopieren-Button), Fußzeile "Status: Normal", Navigation Docs/Product/Data/Console/Models/Subscriptions/Enterprise/Changelog. Genaue Farben/Wortmarkenform nicht im Text belegt (nur "OpenCode font" erwähnt). TUI-Startscreen: Doku nennt Home mit Release-Highlights, Composer, Footer-Indikatoren; Aufbau im Detail nicht beschrieben.
- **Keybinds (cli.json, `keybinds`-Objekt, Leader Ctrl+X, `leader.timeout` einstellbar):** Palette ctrl+p / super+k; Diff-Viewer mit j/k, ]/[ Hunk, n/p Datei, b Dateibaum, s Single-Patch, d Quelle, v Ansicht, f Vollbild, m "reviewed", ? Hilfe; Sidebar <leader>b, Panes <leader>←/→, Terminal <leader>t, Status <leader>s; Tabs ctrl+tab, ctrl+1-9, Reopen ctrl+shift+t; session.background ctrl+b; Queue <leader>return, queued undo ctrl+u; Modell <leader>m, Agent <leader>a, f2 zyklisch, shift+tab Agent, ctrl+t Variante; Which-Key-Overlay ctrl+alt+k (Hinweisleiste für Leader-Kürzel).
- **Commands:** Markdown in `.opencode/commands/` (Namespace per Ordner), Frontmatter description/agent/model/subagent, Platzhalter $ARGUMENTS, $1.., Shell-Einfügung !`cmd`.
- **Themes (docs/themes):** Token-Gruppen text/background/border/scrollbar/diff/syntax/markdown; Diff-Schlüssel belegt: `diff.text.added`, `diff.text.removed` (Kontext/Highlight/Zeilennummer nicht namentlich genannt); `border.base`; `text.action.primary/secondary/destructive` mit Zuständen $hovered/$focused/$pressed/$selected/$disabled; `text.formfield`; `@dialog.background.base`; Tiefe über `background.raised` (base/high/max) für Panels, Dialoge, Toasts. Keine Hex-Werte der Standard-Themes im Text.
- **Share:** /docs/share und /docs/config liefern keine Share-Werte (404 bzw. nicht enthalten); `opencode.ai/config.json` ist laut Doku das Schema. Share bleibt unbelegt.

## E. Verbleibende Lücken
- Claude-Changelog: ca. 25.09.-04.10., 10.-14.10., 28.10.-10.11., 24.11.-30.11. nicht gelesen.
- Diff-Zeilenfarben: bei keinem Produkt als konkrete Werte in der offiziellen Doku gefunden; empfehlenswert, aus eigenem Farbschema abzuleiten (Zeilenhintergrund dezent getönt, Wort-Highlight stärker, Zeilennummernrand neutral).
- OpenCode-Startbildschirm als Bild/Video (terminal-landscape-light) nicht auslesbar; nur Seitentext.
- grok.com weiterhin nicht freigegeben.

---
# F VISUELLE VERMESSUNG (Stand 20.12.2026)
Legende: [GEMESSEN] = Pixelwert aus echtem Frame/Bild per Skript; [GESCHÄTZT] = nach Augenmaß aus Bild; [DOKU] = aus offizieller Textdoku; [NICHT BELEGT] = keine Bildquelle erreichbar.
Bildmaterial lokal (Scratchpad /tmp/claude-0/s/103877693479/scratchpad/agents2/): opencode/ (Hero-Video terminal-landscape-light 1344x840 + 13 Frames, Card-Hover Desktop/Terminal/Mobile 720x900 + je 10-13 Frames, og-Bild, Hintergrund-AVIFs), codex/ (Video-Poster der App, Wallpaper, OG), claude/ (leer: assets.claude.com, www.claude.com, cdn.openai.com und openai.com sind im Netz nicht freigegeben; code.claude.com liefert keine Desktop-Screenshots als Datei). Hinweis: Die Frames zeigen das Produkt in dunklem Terminal ("light" im Dateinamen = Seitenmodus, nicht Terminalfarbe).

## F1 OpenCode (Terminal-TUI) - Quelle: opencode.ai Hero-Video 13.12.-20.12.2026 (Pfad /files/site/2026-11/media/heroes/terminal-landscape-light.1344.av1.2495c008.mp4), Version im Bild "2.2.5"
Fensterfläche (Terminal, ohne Rahmenpolster): 940x528 px im 1344x840-Frame = 70 % Seitenbreite. Alle Prozent unten = Anteil der Terminalbreite 940 px.
- **Farben [GEMESSEN]:** Seitenhintergrund #161616; Terminal #050505; Karten (Nutzernachricht, Diff-Block, Tool-Karte, Permission-Karte) #111111; Eingabefeld #1e1e1e; Button-/Hinweisleiste der Permission-Karte ca. #1a1a1a bis #1e1e1e (Auswahl-Pill "Allow once" blau-dunkel ca. #1f2d4a mit weißem Text [GESCHÄTZT]); Linke Akzentlinie Eingabe/Nutzernachricht #7c8ecf bis #91a7e2 (Indigo-Blau, 3 px); Linke Linie Permission-Karte dunkles Blaugrau #252e3a; Diff hinzugefügt Zeilenhintergrund #1f2d36 (dunkles Petrol, kein Grün!), "+"-Zeichen #b8d292 (hellgrün); Diff entfernt Zeilenhintergrund #36202a (dunkles Weinrot), "-" in Rot ca. #e06c75 [GESCHÄTZT]; Syntax: Schlüsselwörter kursiv violett ca. #b48ead..#a78bfa, Strings/Zahlen orange ca. #f0a35e, Typen gelb ca. #e5c07b, Bezeichner rosa/rot ca. #e06c75, Operatoren cyan ca. #56b6c2 [alle GESCHÄTZT]; "Build" blau #7b8fe0 [GESCHÄTZT]; Warn-Icon und laufender Befehl "bun test" orange #f0a35e [GESCHÄTZT]; Sekundärtext Grau #6e6e6e..#8a8a8a [GESCHÄTZT]; Primärtext #f5f5f5 [GESCHÄTZT].
- **Typografie:** Monospace (serifenlos, DM-Mono-/Berkeley-artig, eigene "OpenCode font"), ca. 13 px bei 940 px Fensterbreite (1,4 %), Zeilenhöhe 18 px (1,9 % der Breite); keine Fettschrift außer Tabtitel und Hinweiskürzel ("shift+tab", "ctrl+p" hell/weiß, Beschriftung "agents", "commands" grau).
- **Wortmarke [GEMESSEN/GESCHÄTZT]:** Pixelblock-Schrift "open" (grau #6b6b6b mit dunklen Innenflächen) + "code" (weiß #ffffff), Buchstaben aus quadratischen Blöcken, Breite 373 px = 39,7 % der Fensterbreite, Höhe ca. 55 px; sitzt auf ca. 42 % der Fensterhöhe, horizontal zentriert. "open" hat Einfärbung wie "Schatten" (Innenflächen der o, p, e, n dunkelgrau).
- **Startzustand [GEMESSEN]:** Wortmarke -> darunter Eingabefeld, Breite 712 px = 75,7 % (links 12,3 %, rechts 12,3 %), Höhe 82 px; linke Akzentlinie 3 px #7c8ecf; Eingabetext "Add support for the " mit weißem Blockcursor; darunter in dem Feld Zeile "Build · Claude Opus 5.5 OpenCode" (Agent blau, Punkt grau, Modell weiß, Provider grau). Unter dem Feld Hinweiszeile: links "~/my-app:main" (grau), rechts "shift+tab agents  ctrl+p commands" (Kürzel weiß, Wort grau). Unten rechts im Fenster Version "2.2.5" grau, ca. 2,5 % vom Rand.
- **Sitzungsansicht [GEMESSEN]:** Oben Tab-Leiste, 1 Zeile (Tab "SAVE10 discount support" fett, links Spinner-/Status-Icon (":·" animiert, bei Warnung "!"), rechts "+" für neuen Tab); Inhalt linksbündig mit 4,8 % Innenabstand (45 px), rechts 2,6 %; Karten sind Vollbreite-Blöcke (95,5 %) mit 3 px linker Linie (Nutzernachricht indigo, Tool-/Permission-Karte dunkles Blaugrau), vertikaler Abstand zwischen Karten ca. 1 Zeile (18-20 px). Assistentenantwort ohne Karte, direkt auf Terminalhintergrund; Zusammenfassung "→ Explored: 1 read" grau eine Zeile.
- **Diff-Block [GEMESSEN]:** Karte #111111; Zeilennummer-Spalte (grau, rechtsbündig, 2 Ziffern) + Vorzeichen-Spalte (+/-) + Code; Zeilenhintergrund nur auf den geänderten Zeilen, Breite etwas schmaler als Karte (Einzug 4 % links, 4 % rechts); entfernte Zeile zeigt ALTE Zeilennummer, hinzugefügte die neue; ungeänderter Kontext ohne Hintergrund. Kein Kopfzeilen-Dateiname im Frame sichtbar.
- **Freigabeblock [GEMESSEN]:** Karte mit Titel "△ Permission required" (orange Dreieck, weiß), darunter "$ bun test" in Mono, unten abgesetzte Leiste (Höhe 52 px = 5,5 %) mit drei Textbuttons: "Allow once" (ausgewählt: blaue Pill, weißer Text) / "Always allow" / "Reject"; rechts in der Leiste Hinweise "ctrl+f fullscreen   ⇆ select   enter confirm" (Kürzel weiß, Wort grau). Genau diese Reihenfolge = Fokus startet links.
- **Laufende Tool-Zeile:** "⠇ bun test" orange mit Braille-Spinner (kein Kasten). Ergebnis später als eigene Karte: "$ bun test", Ausgabe grau, Testzeilen "5 pass / 0 fail".
- **Statuszeile (Arbeitsphase) [GEMESSEN]:** links Fortschritts-Streifen aus kleinen Blöcken (Knight-Rider-artige Punktleiste blau) + "esc interrupt"; rechts "6.5K (3%)" grau + "ctrl+p commands". Im Ruhezustand links "~/my-app:main". Nach der Antwort Fußzeile der Nachricht: "Build · Claude Opus 5.5 · 6.5s · 154.7 tok/s" (Build blau, Rest grau).
- **Wireframe (940x528):**
```
┌ ! SAVE10 discount support ──────────────────────── + ┐  Tab-Zeile
│▌ Add support for the SAVE10 discount code            │  Nutzerblock (#111, Linie indigo)
│  I'll start by exploring ...                         │  Antwort (ohne Karte)
│  → Explored: 1 read                                  │
│ ┌ 4  return items.reduce(...)                      ┐ │  Diff-Karte (#111)
│ │ 7 + const DISCOUNTS ...   (Zeile petrol #1f2d36) │ │
│ │ 8 - return subtotal(items) (Zeile weinrot #36202a)│ │
│ └──────────────────────────────────────────────────┘ │
│  ⠇ bun test                                          │  Tool läuft (orange)
│▌△ Permission required                                │  Freigabekarte
│▌$ bun test                                           │
│▌[Allow once] Always allow  Reject  ctrl+f fullscreen ⇆ select enter confirm │
│▌ _                                    (Eingabe #1e1e1e)                     │
│▌ Build · Claude Opus 5.5 OpenCode                    │
│ ⣿··· esc interrupt            6.5K (3%)  ctrl+p commands │  Statuszeile
└───────────────────────────────────────────────────────┘
```
- **Eckigkeit:** Alle Karten und das Eingabefeld sind rechteckig, Radius 0, nur 3-px-Balken links. Das ist der Stil, den die Person als "eckig mit Balken links" meint.

## F2 OpenCode Desktop-App - Quelle: opencode.ai Card-Hover/Loops (Video 720x900, perspektivisch geneigt) Dez 2026
- **Farben [GEMESSEN]:** Fenster #121212, Seitenleiste #040404, Fond #161616, Nutzer-Blase #2c2c2c; Diff hinzugefügt: Zeilenhintergrund dunkles Grün (ca. #16301f [GESCHÄTZT]), Zeile mit linkem hellgrünen 2-px-Balken (Zeile 12 "start={4}"), entfernt: dunkles Rot (ca. #3a1a1e [GESCHÄTZT]); Zähler "+1 -0" grün/rot.
- **Layout [GESCHÄTZT]:** schmale Seitenleiste links (ca. 6-8 % Breite im eingeklappten Zustand mit Raster-Icons der Projekte), Kopfzeile mit Projekt-Badge "A antarctica-site / Write the press kit copy ···" (Projektinitiale in grauem 18-px-Quadrat mit Radius ca. 4 px, Breadcrumb mit "/"), rechts oben Status-Ring. Hauptspalte: Nutzernachricht als rechtsbündige Blase (Radius ca. 12 px, #2c2c2c), Antwort als reiner Text links ohne Kasten (Sans-Serif, Inter-artig, 15 px), Dateiblock mit Kopf (React-Icon, "src/pages/trailer.tsx", "+1 -0", Auf/Zu-Chevron), Code in Mono mit Zeilennummern.
- **Eingabe [GEMESSEN/GESCHÄTZT]:** abgerundetes Feld (Radius ca. 14 px, #1e1e1e), Platzhalter "Add follow-up, / for commands, @ for context...", Zeile darunter: links "+" und Modell "Claude Opus 5.5 ⌄", rechts weißer quadratischer Stop-Knopf mit schwarzem Quadrat (Radius ca. 8 px). Dritte Spalte: Browser-Vorschau mit Adressleiste ("http://localhost:5173/trailer", Zurück/Vor/Neuladen, Element-Wähler, "···").
- **Wireframe:**
```
┌──┬───────────────────────────────┬──────────────────────┐
│▦ │ [A] antarctica-site / Titel ··· ○│ ← → ⟳ localhost:5173 ⌖ ··· │
│▦ │            (Nutzerblase) ▭▭▭  │  Vorschau der App     │
│▦ │ Antwort-Text ...              │                       │
│  │ ┌ src/pages/trailer.tsx +1 -0 ⌄┐│                       │
│  │ │ 12 start={4} (grüner Balken) ││                       │
│  │ ┌ Add follow-up, / @ ... ──────┐│                       │
│  │ │ +  Claude Opus 5.5 ⌄    [■] ││                       │
└──┴───────────────────────────────┴──────────────────────┘
```

## F3 Codex App (ChatGPT-Desktop/Codex) - Quelle: developers.openai.com/codex/app Video-Poster (Dez 2026, Modell-Texte GPT-5.4/5.5)
- **Heller Modus [GEMESSEN/GESCHÄTZT]:** Hintergrund weiß (#ffffff), Text fast schwarz (#1a1a1a). Start: zentrierte Überschrift "What will you build?" bzw. "What should we work on?" (Sans-Serif ca. 36-40 px bei 1600 px Breite = 2,3-2,5 %, normales Gewicht). Darunter "Projekt-Pille" (Ordner-Icon + Name + Chevron, Hintergrund #f3f3f3, vollrund).
- **Eingabe:** großes Feld, Breite 69 % (Poster 1: 1105 px von 1600) bzw. 94 % (Poster 3, breite Variante); Radius ca. 24 px (stark gerundet), 1 px feine Kontur #e5e5e5 + weicher Schatten; Text 17-20 px; darunter Zeile: "+" links, Berechtigungs-Auswahl "Full access ⌄" in orange-rot (#d9663a [GESCHÄTZT], mit Schild-Icon) bzw. "Custom ⌄" (grau, Zahnrad), rechts Modell "GPT-5.4 ⌄" / "5.5 Extra High ⌄", "Medium ⌄", Mikrofon-Icon, schwarzer runder Senden-Knopf (Pfeil nach oben, Durchmesser ca. 44 px = 2,8 %). Integrationen als Inline-Pillen im Text (Slack/Gmail/Google Calendar/Notion, Hintergrund helles Violett #efe9fb, Schrift Violett).
- **Zusatzzeile unter Eingabe:** "+ Connect your favorite apps to Codex" grau, 15 px.
- **Kopfleiste:** Ampel-Knöpfe, Seitenleiste-Toggle, Zurück/Vor, "New chat", "···"; rechts Konto-/Modus-Icon und Panel-Toggle.
- **Ziehen/Ablegen:** beim Datei-Ziehen färbt sich das Feld hellblau, Pill "Hold shift to drop", grüner Plus-Kreis.
- **Wireframe:**
```
┌ ●●● ▯ ← → ✎  New chat ···                              [▣⌄] [▯] ┐
│                                                                  │
│                      What will you build?                        │
│                      ( 📁 work ⌄ )                               │
│     ╭──────────────────────────────────────────────╮             │
│     │ Can you check [Slack] [Gmail] ... |           │             │
│     │ +  (⚠ Full access ⌄)        GPT-5.4 ⌄ Medium ⌄ 🎙 (↑)│      │
│     ╰──────────────────────────────────────────────╯             │
│     + Connect your favorite apps to Codex                         │
└──────────────────────────────────────────────────────────────────┘
```
- **Codex CLI:** Bildmaterial nur OG-Karten (blauer Verlauf #2637b8..#4a43c6 mit weißer Typografie, Titel unten links ca. 10 % Höhe, ChatGPT-Wortmarke oben links, Logo oben rechts) - keine TUI-Screenshots erreichbar. TUI-Elemente nur aus Changelog [DOKU]: Rahmen um Composer, Statuszeile mit Boxen/Badges, Sidebars, Teiler mit Resize-Cursor, Command Center.

## F4 Claude Code - [NICHT BELEGT durch Bild]; [DOKU] aus code.claude.com (Dez 2026)
Keine Screenshot-Dateien erreichbar (Hosts assets.claude.com / www.claude.com gesperrt, Docs-Bilder liefern keinen Inhalt). Textbelegte Struktur:
- **Desktop-Code-Tab:** Sessionliste links (Gruppieren/Sortieren/Archiv), Titelleiste mit Rail-Toggle, rechte Karten (Environment, Changes "+12 -1", Context, Background tasks), Prompt-Box zentriert mit Steuerzeile (Umgebung, Ordner, Worktree-Schalter, Modus, Modell, Kontext-Meter), graue Vorschlagszeile, Panes (Chat/Diff/Browser/Terminal/Files/Plan/Tasks) ziehbar. Freigaben als Inline-Karte mit 4 Aktionen. Quelle code.claude.com/docs/en/desktop.
- **Terminal:** Eingabe fest unten, Footer links Modusanzeige (`⏸ manual mode on` grau ...), rechts eigene Statuszeile (JSON-Felder siehe Abschnitt B), Startbanner mit Maskottchen, `❯`-Zeiger in Listen, Spinner mit Verb, Queue über Spinner, Pill `⧉ name` für Artefakte. Diffs: Doku nennt nur "+/-"-Zeilen mit Syntaxfarben, kein Hex.
- Farb-/Radiuswerte: [NICHT BELEGT]. Als Referenz für den Look gilt die Stil-Aussage: Claude Desktop ist hell/warm-neutral mit Serifen-Überschriften (bekannt aus claude.ai), hier nicht neu geprüft.

## F5 Grok Build - [NICHT ERREICHBAR]
x.ai/grok.com-Seiten nicht abrufbar; keine Bilder. Nur funktionale Angaben aus Abschnitt 4.

## F6 Konkrete Übernahmewerte für OpenHarness (abgeleitet, [GESCHÄTZT]; Farben an eigenes Farbschema anpassen)
- **Eckiges Eingabefeld:** Radius 0; Fläche eine Stufe heller als die Karten (Bildwerte #1e1e1e auf #050505/#111111, d. h. Stufen +0/+12/+25 Helligkeitsstufen); linke Balkenlinie 3 px in Akzentfarbe; darunter Zeile "Agent · Modell Provider" (Agent in Akzent, Rest grau/weiß); Hinweiszeile unter dem Feld: links Pfad:Branch grau, rechts "Kürzel(weiß) Beschriftung(grau)". Cursor als gefüllter Block.
- **Diff:** Hinzugefügt = dunkler kühl-petrol Hintergrund (#1f2d36) statt Neon-Grün; entfernt = dunkles Weinrot (#36202a); Vorzeichen-Spalte mit Gutter; nur Änderungszeilen getönt; Nummer = alte Nummer bei "-".
- **Freigabekarte:** Titel mit Warndreieck (orange) "Permission required"; Befehl in Monospace mit "$"; unten abgesetzte Aktionsleiste: [Allow once] (vorgewählt, blaue Pill) · Always allow · Reject; rechts Hinweise "ctrl+f fullscreen · ⇆ select · enter confirm". Linker Balken dunkles Blaugrau.
- **Statuszeile:** Ruhe: Pfad:Branch | rechts Tokens (Prozent) + "ctrl+p commands"; Arbeit: Block-Fortschritt + "esc interrupt".
- **Tabs:** eine Zeile oben, aktiver Tab fett mit Statusglyph, "+" rechts.
- **Startanimation (Hero-Video-Ablauf):** Pixelwortmarke erscheint, Eingabe tippt "Add support for the SAVE10 discount code" selbst, Wechsel zur Sitzung (Frame 05), Diff-Karte baut sich auf (Frames 07-08), Freigabekarte erscheint (08-09), Ergebnis + Test grün (12-13). Dient als Vorlage für eine Startanimation.
- **Apple-Anmutung:** Für die Office-/Suite-Seite eignen sich Codex-App-Werte (weiß, großer Radius 24 px, 1-px-Kontur + weicher Schatten, kreisrunder schwarzer Senden-Knopf, Pillen für Auswahl) - nicht das Terminal-Eckige.

## F7 Funktionen, die in Abschnitten 1-5 fehlten (Dez 2026)
- **Claude Code Slash-Befehle (docs/en/commands, 17 Auszüge): ** /access /add-dir /advisor /agents /artifacts /auto-mode-setup /autocompact /autofix-pr /background /batch /branch /btw /bug /cd /changelog /chrome /claude-api /clear /code-review /color /compact /config /context /copy /cost /debug /design /desktop /diff /doctor /effort /exit /export /fast /feedback /focus /fork /goal /help /hooks /ide /init /insights /install-github-app /install-slack-app /keybindings /list-agents /login /logout /loop /mcp /memory /mobile /model /motion /notifications /output-style /permissions /plan /plugin /powerup /pr-comments /privacy-settings /project /recap /reload-plugins /reload-skills /remote-control /remote-env /rename /restart /resume /review /rewind /run /sandbox /schedule /scroll-speed /security-review /ship /simplify /skill-doctor /skills /statusline /stats /status /stop /subtask /tags /tasks /team-onboarding /teleport /terminal-setup /theme /tui /ultrareview /update-config /upgrade /usage /usage-credits /verify /vim /voice /web-setup /whiteboard /workflows (aus der Befehlstabelle; vollständige Beschreibung in code.claude.com/docs/en/commands).
- **Claude Code Hooks (35 Ereignisse, 5 Handlertypen command/http/mcp_tool/prompt/agent):** SessionStart/End, Setup, UserPromptSubmit/-Expansion, Stop/-Failure, Interrupt, PreToolUse, PermissionRequest/-Denied, PostToolUse/-Failure/-Batch, PreSkillShellCommand, SubagentStart/Stop, TaskCreated/Completed, TeammateIdle, PreCompact/PostCompact, PreModelSwitch/PostModelSwitch, Elicitation(+Result), InstructionsLoaded, ConfigChange, CwdChanged, DirectoryAdded, FileChanged, WorktreeCreate/Remove, Notification, MessageDisplay. UI: `/hooks` = schreibgeschützter Browser, Zeilen mit Quelle (User/Projekt/Lokal/Plugin/Session), Detailansicht mit Befehl und Fundstelle, letzter Eintrag "All events" (code.claude.com/docs/en/hooks).
- **Claude Code Permissions-UI:** /permissions mit Tabs (u. a. Auto-Tab), Regeln, Löschbestätigung mit Default "No"; /sandbox; /fewer-permission-prompts; Modi manual/acceptEdits/plan/auto/dontAsk/bypass.
- **Codex CLI-Unterbefehle (learn.chatgpt.com/docs/developer-commands, Dez 2026):** codex agents, app, app-server, archive/unarchive, completion, delete, doctor, exec, execpolicy, features, fork, login/logout, mcp, plugin (+ marketplace), queue, remote-control, resume, review, sandbox, update. Slash-Befehle belegt: /goal /persistent /plan /review /status /init /mcp /feedback /diff /agents /plugins /statusline /config (aus Changelog). Vollliste in der Doku nicht abgerufen.
- **OpenCode:** Which-Key-Overlay, queued prompts (Undo/Delete), Diff-Viewer mit "mark reviewed", Sidebar/Pane-Fokus per Leader, Prompt-Stash (stash/pop/list, unbelegte Standardtasten), composer-Listen für Subagenten/Shells/Terminals (hoch/runter, Auswahl, Interrupt), Tab-Verlauf (ctrl+i), Quick-Switch <leader>1-9.
- **Grok Build:** nicht erreichbar.

## F8 Ehrliche Lücken dieser Runde
- Claude-Code-Desktop/Terminal-Screenshots konnten nicht beschafft werden (Hosts gesperrt). Claude-Maße = Doku, nicht gemessen.
- Codex-CLI-TUI-Screenshots fehlen; Codex-App nur aus Video-Postern (helles Theme, 1600 px).
- OpenCode: Dark-/Light-Seitenvarianten der Heros waren nur als 3-6 KB-Hintergrund-AVIFs (nicht ausgewertet; ffmpeg dekodiert sie als Verlauf/Textur). Weitere Frames (Desktop-Hover) sind perspektivisch verzerrt, daher Prozentwerte dort nur grob.
- Syntax-/Fehlerfarben sind visuell geschätzt, nur Flächenfarben sind gemessen.
