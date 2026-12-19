# Recherche-Matrix · Open Suite und OpenHarness

**Stand: 19.12.2026.** Alle Quellen wurden an diesem Tag abgerufen.

Quellen:
- Sonnet A: Codex, OpenCode, Claude Code, Microsoft 365.
- Sonnet B: Grok Build, Antigravity, Adobe, Apple Creator Studio, Bildschirm-APIs.
- Eigene Prüfung: Electron-Doku im Repo, Hugging-Face-API für den Modellkatalog, Projektunterlagen.

Kennzeichnung:
- **[V]** verifiziert. Die offizielle Seite oder das offizielle Repo wurde gelesen.
- **[S]** nur als Auszug einer offiziellen Seite in der Websuche gesehen.
- **[U]** unverifiziert. Drittquelle oder Modellwissen.

Status einer Funktion: verfügbar, angekündigt, experimentell oder unbekannt.

**Netzgrenze dieser Sitzung:** developers.openai.com, opencode.ai, x.ai, antigravity.google, helpx.adobe.com, support.apple.com und support.microsoft.com waren nicht abrufbar. Zellen, die nur auf diesen Seiten belegt wären, tragen deshalb [S] oder [U].

## 1. Agentenwerkzeuge im Vergleich

| Dimension | Claude Code 2.1.353 (18.12.2026) [V] | OpenAI Codex (CLI, IDE, App, Web) | OpenCode (anomalyco/opencode, vormals sst) | Grok Build (`grok`, Beta seit 05/2026) [V] | Google Antigravity 2.0 (05/2026) [S] | Ableitung für OpenHarness |
|---|---|---|---|---|---|---|
| Projektkontext | CLAUDE.md, `.claude/rules`, Auto-Memory. AGENTS.md als Fallback | AGENTS.md, hierarchisch [S] | AGENTS.md [V], `instructions`-Globs [U] | AGENTS.md, CLAUDE.md, AGENT.md vom Repo-Root bis ins Arbeitsverzeichnis; Ordner-Trust | Rules, Workflows, AGENTS.md, `~/.gemini/GEMINI.md` | Liest AGENTS.md, dann CLAUDE.md und OPENHARNESS.md hierarchisch vom Git-Root. Größe sichtbar im Kontextpanel. **Umgesetzt** |
| Planung | Plan-Modus, Freigabe des Plans | [U] | Agent „plan“ (nur lesend), Tab wechselt zu „build“ | Plan-Modus, nur `plan.md` beschreibbar, Review-Tasten | Artefakte: Taskliste, Implementierungsplan, Walkthrough | Plan-Modus: nur lesende Tools, Plan als Artefakt mit Freigabe. **Umgesetzt** |
| Tools und Terminal | Bash, Read/Edit/Write/Glob/Grep, Monitor | Shell, Sandbox-Modi `read-only`, `workspace-write`, `danger-full-access` [S] | bash, Datei-Tools, LSP [U] | `run_terminal_command`, Hintergrundbefehle, kill, monitor | Terminal mit Deny/Ask/Allow | Desktop: `read_file`, `list_dir`, `search`, `write_file`, `edit_file`, `run_command` mit Zeitlimit und Abbruch. **Umgesetzt** |
| Browser | Claude in Chrome (Login-Sitzung, Pause bei Login und CAPTCHA, DOM und Konsole) | Cloud-Agent [U] | nur über MCP | kein Browser-Tool, nur `web_fetch` | Browser-Subagent mit Klicks und Aufnahmen `recording.webm` | Strukturiert zuerst (DOM und Accessibility Tree), Elementreferenzen, Screenshot nur bei Bedarf. **Umgesetzt (Desktop: eingebettete Tabs; Web: Seitenkopien über den Server)** |
| Editor | VS Code, JetBrains, Desktop-Diff | IDE-Extension | Desktop (Beta) | keiner, ACP für Zed, Neovim, Emacs | vollständige IDE | Dateibaum, Viewer und Diff-Ansicht im Projektpanel. Kein vollständiger Editor. **Teilweise** |
| Git | Branches, PRs, Worktrees `-w` | Cloud erzeugt PRs [U] | [U] | `grok clone`, `-w` Worktree, `/fork --worktree` | [U] | `git status`, `diff`, `add`, `commit`, `branch`, `worktree add` als freigabepflichtige Tools. **Umgesetzt (ohne Push)** |
| Diffs | IDE- und Desktop-Diff, `/code-review` | [U] | [U] | Plan-Review mit Zeilenkommentar | Artefakt-Kommentare | Jede Schreibaktion zeigt vor der Freigabe einen Unified Diff. **Umgesetzt** |
| Freigaben | 6 Modi: default, acceptEdits, plan, auto, dontAsk, bypassPermissions. Deny gilt immer | Zwei Achsen: Sandbox und Approval-Policy (`on-request`, `never`) [S] | allow/ask/deny je Aktion und Agent | 6 Modi wie Claude Code; deny > ask > allow; `rm`, `git push` fragen immer | Request Review / Always Proceed, Allow- und Deny-Liste | 4 Modi: Fragen, Bearbeitungen erlauben, Plan, Alles erlauben (nur im Projekt). Deny-Regeln immer wirksam; zerstörerische Befehle fragen immer. Protokoll jeder Freigabe in der Sitzung. **Umgesetzt** |
| Skills | SKILL.md mit Frontmatter | Skills [S] | SKILL.md (liest `~/.claude/skills`) [U] | SKILL.md, kompatibel zu `.claude` und `.cursor` | SKILL.md [S] | SKILL.md aus `.openharness/skills`, `.claude/skills`, `.agents/skills`. Name und Beschreibung im Systemprompt, Inhalt per Tool `load_skill`. **Umgesetzt (Desktop)** |
| MCP | HTTP, SSE, stdio, WS; Scopes; OAuth | Client und `codex mcp-server` | lokal und remote | stdio, HTTP/SSE; liest `.mcp.json` | unterstützt | Desktop: stdio-MCP-Client aus `.mcp.json` (tools/list, tools/call), Tools freigabepflichtig. HTTP-Transport geplant. **Teilweise** |
| Subagenten | Explore, Plan, eigene | [U] | `@general` | eine Ebene, explore/plan nur lesend | modulare Subagents | Nicht im ersten Kern. Später eine Ebene, nur lesend. **Geplant** |
| Wiederaufnahme | `--resume`, Checkpoints, `/rewind` | resume [U] | `/undo` und `/redo` | `/resume`; `/rewind` stellt **keine** Dateien her | persistent im Manager | Sitzungen mit Verlauf, Tool-Protokoll und Freigaben werden gespeichert und fortgesetzt. Vor jeder Dateiänderung ein Checkpoint, „Änderung zurücknehmen“ stellt die Datei her. **Umgesetzt** |
| Modellwahl | `/model`, Effort, Wechsel in der Sitzung | per Config | Provider-agnostisch (Models.dev) | `/model`; drei API-Formate (chat_completions, responses, messages) | Gemini-Familie | Modell je Nachricht wählbar. Adapter für Anthropic, OpenAI, Google, Scaleway (OpenAI-kompatibel), lokal (llama.cpp, OpenAI-kompatibel). **Umgesetzt** |
| Kontext und Kosten | Statuszeile, `/compact` | [U] | [U] | `/usage` | Limits pro 5 h und Woche | Tokenzähler je Antwort (aus der Anbieterantwort), Kontextpanel. **Umgesetzt (Tokens, ohne Preise)** |
| Sprache und Bildschirm | Computer-Use (macOS) | – | – | keine | Live-Sprachtranskription | OpenDive: Live-Video, deutsche Transkription, Sprachausgabe, Unterbrechung. **Umgesetzt (Desktop)** |

### Produktentscheidungen aus den Widersprüchen
1. **Freigabemodi.** Claude Code und Grok Build haben sechs Modi. Codex trennt Sandbox und Freigabe in zwei Achsen. OpenHarness übernimmt die Projektgrenze als feste Sandbox-Achse: Ohne Projektwahl gibt es keine Schreib- und Shell-Tools, und Pfade außerhalb des Projekts werden immer abgelehnt. Dazu kommen vier verständliche Freigabemodi. Den Modus „auto“ mit Klassifikator lassen wir weg, weil er eine eigene Sicherheitsbewertung verlangt.
2. **Rewind.** Grok setzt nur die Konversation zurück, Claude Code auch Dateien, aber nicht die Änderungen durch Bash-Befehle. OpenHarness legt vor jeder Dateiänderung durch ein Tool einen Datei-Checkpoint an. Die Oberfläche nennt die Grenze: Änderungen durch Shell-Befehle verfolgt nur Git.
3. **Browser.** Claude in Chrome setzt einen direkten Anthropic-Plan voraus, Antigravity ist bei den Profilen widersprüchlich. OpenHarness nutzt deshalb eigene, sichtbar verbundene Tabs im Desktop. Ein fremdes Browserprofil mit Cookies wird nicht übernommen.
4. **Grok Build** bleibt reine Funktionsreferenz. Die API-Auswahl aus Harness.md (OpenAI, Anthropic, Google, Scaleway, ElevenLabs) gilt unverändert. xAI ist ausgeschlossen.

## 2. Suite-Referenzen (Microsoft 365, Adobe, Apple Creator Studio)

| Suite-App | Referenzen | Kernablauf der Referenz | Werkzeuge und Shortcuts (Status) | Undo | Formate der Referenz | Konkrete Erkenntnis → Entscheidung |
|---|---|---|---|---|---|---|
| OpenPics | Photoshop (Desktop/Web), Pixelmator Pro (Creator Studio) | Öffnen → Ebenen und Auswahl → Anpassen → Export | V, M, L, B, E, T, C [U]; Strg+J Ebene duplizieren [U] | Protokoll-Bedienfeld, bis 1000 Schritte [S]. Bericht über Undo-Fehler in Photoshop 2026 [S] | PSD, TIFF, JPEG, PNG; Export PNG/JPEG/WebP | Ebenen, Pinsel, Radierer, Text, Formen, Zuschneiden und Anpassungen. Werkzeugtasten V/B/E/T/U/C. Undo bis 200 Schritte mit sichtbarem Verlaufszähler. Export PNG, JPEG und WebP mit Qualitätsregler. Eigenes Projektformat `.openpics` |
| OpenVids | Premiere Pro, Final Cut Pro; Clipchamp als Nebenreferenz; Premiere Rush eingestellt [S] | Import → Timeline → Schnitt → Titel → Export | J/K/L, I/O, Blade (B/C), Strg+Z [U/S] | Verlauf-Bedienfeld | H.264/HEVC Master; Clipchamp MP4 bis 1080p kostenlos [S] | Timeline mit Clips, Trimmen und Teilen (S), Titeln und Blenden. Wiedergabe mit Leertaste und J/K/L. Export WebM, im Browser per MediaRecorder in Echtzeit. MP4 nur, wo der Browser es aufnehmen kann. ProRes nicht im Web |
| OpenSounds | Audition, Logic Pro | Wellenform bzw. Mehrspur → Mix → Export | Leertaste Wiedergabe [U] | Strg+Z | Audition 6–192 kHz, bis 32 Bit [S]; Logic WAV/AIFF/MP3 [S] | Mehrspur-Editor mit Wellenform, Schneiden, Gain, Fade, Mute und Solo. Export WAV 16/24/32-float mit 44,1/48 kHz und Dither bei 16 Bit. Aufnahme per Mikrofon, wo erlaubt |
| OpenIcons | Illustrator | Zeichenfläche → Pfade und Formen → SVG-Export | V, A, P; Strg+G [U] | Strg+Z | SVG-Optionen: Dezimalstellen, Minify, Responsive, Schrift als Pfad [S] | Vektoreditor mit Formen, Pfadwerkzeug, Gruppen und Ausrichtung. SVG-Export mit Dezimalstellen, Minify und Responsive. Projektformat getrennt vom Export (Adobe-Empfehlung). PNG-Export in mehreren Größen |
| OpenDocs | Word | Leer oder Vorlage → Formatvorlagen → Export PDF/DOCX | Strg+Z/Y, Strg+S, Strg+F, Strg+H, Strg+B [S] | mehrstufig | docx, pdf, odt, rtf, txt, html [V Learn-Enum] | Formatvorlagen H1–H3, Navigationsleiste aus Überschriften, Suchen und Ersetzen. Import DOCX, HTML, MD, TXT. Export DOCX, ODT, HTML, MD, TXT und PDF über die Druckansicht |
| OpenSheets | Excel | Arbeitsmappe → Formeln → Diagramm → Export | F2, F4, Alt+=, Strg+T [S] | Strg+Z; Strg+Y = Wiederholen | xlsx, csv, tsv, json (Power Query) [V] | Raster mit Formeln (SUMME, MITTELWERT, MIN, MAX, ANZAHL, WENN, Bezüge, Bereiche), F2 und Alt+=. Import CSV, TSV, XLSX, JSON. Export XLSX, CSV, JSON |
| OpenSlides | PowerPoint, Keynote | Folien → Layout → Präsentieren → Export | F5, Umschalt+F5, Esc [S] | Strg+Z | PDF, PNG je Folie, MP4 [S] | Folienliste, Layouts, Textfelder, Formen und Bilder. Präsentieren mit F5 und Umschalt+F5. Export PPTX, PNG der aktuellen Folie, PDF über die Druckansicht und eigenes JSON |
| OpenForms | Microsoft Forms | Fragen → Verzweigung → Antworten → Excel | Fragetypen Auswahl, Text, Bewertung, Datum, NPS … [S] | – | Antworten „In Excel öffnen“: Spalte je Frage, Zeile je Antwort [S] | Fragetypen Text, Absatz, Einzel- und Mehrfachauswahl, Dropdown, Bewertung, Datum, Zahl, NPS. Pflichtfelder, Verzweigung, Vorschau und lokale Antworten. Export CSV und XLSX mit ID und Zeitstempel, eigenständiges HTML-Formular |
| OpenSites | SharePoint-Seiten, Sway (Windows-App eingestellt am 01.06.2026 [S]) | Vorlage → Abschnitte per „+“ → Veröffentlichen | – | – | kein Dateiexport | Abschnittsbaukasten mit Hero, Text, Bildern, Spalten, Galerie, Kontakt und Fußzeile. Vorschau Desktop und Mobil. Export als statisches HTML (eine Datei) oder ZIP |
| OpenBoards | Whiteboard, Freeform | Board → Notizen, Tinte, Formen → Export | Alt+S Auswahl, Alt+Plus/Minus Zoom, Strg+A [S] | – | PNG, SVG [S]; PDF uneinheitlich | Unendliche Tafel mit Haftnotizen, Stift, Formen, Pfeilen und Text, Zoom und Pan. Vorlagen Brainstorming und Retro. Export SVG, PNG und JSON |
| OpenNotes | OneNote, Loop, Apple Notes | Notizbuch → Abschnitt → Seite | Strg+N neue Seite, Strg+Alt+N Unterseite [S] | – | PDF, `.onepkg`, docx teilweise [S] | Notizbücher, Abschnitte und Seiten mit Markdown-Inhalt, Aufgabenlisten, Tags und Suche. Strg+N und Strg+Alt+N. Export der Seite als MD/HTML, des Notizbuchs als ZIP aus Markdown-Dateien |
| OpenGraphs | Excel-Diagramme, Power BI | Daten → empfohlenes Diagramm → Export | – | – | PNG, PDF; Power BI nach PowerPoint [S] | Datentabelle, Diagrammvorschlag nach Datentyp, Säule, Balken, Linie, Fläche, Kreis, Ring, Streuung. Warnung bei Kreis mit mehr als 7 Kategorien. Export SVG, PNG und CSV |

## 3. Bildschirm, Systemton und Plattformgrenzen (für OpenDive)

| Thema | Befund | Entscheidung |
|---|---|---|
| `getDisplayMedia` | Nur nach Nutzergeste; Freigabe jedes Mal neu; `systemAudio` experimentell, Chrome bietet Ton bei Tab und Fenster, aber nicht bei Screens [V/S] | Web: nur gekoppelte, eingeschränkte Nutzung. Kein OpenDive im Web |
| Electron `setDisplayMediaRequestHandler` | `audio: 'loopback'` auf Windows; auf macOS erst ab 14.2 und nur mit `NSAudioCaptureUsageDescription`. Fehlt die Berechtigung, endet der Track ohne Fehler. Linux: kein Loopback dokumentiert [V] | Systemton ist eine eigene Freigabe. Windows: angeboten. macOS ≥14.2: angeboten mit Plist-Schlüssel; ein beendeter Track wird erkannt und gemeldet. Linux: „nicht unterstützt“ ausgewiesen |
| `desktopCapturer` | Fensterliste nur im Main-Prozess; macOS verlangt Bildschirmaufnahme-Berechtigung; Wayland über Portal [V] | Eigener Auswahldialog mit Fenster-Thumbnails, Freigabe genau eines Fensters |

## 4. Abgeleitete Abnahmekriterien

- **OpenHarness.**
  - Ein Anbieter antwortet per Streaming.
  - Abbrechen stoppt den Fetch.
  - Wiederholen erzeugt eine neue Antwort.
  - Die Kopierbox kopiert genau den Codeinhalt.
  - Der Schriftwechsel überlebt einen Neustart.
  - Die Eingabeleiste behält beim Übergang Fokus, Entwurf und Anhänge.
- **Agent.**
  - Eine Schreibaktion zeigt vor der Freigabe einen Diff.
  - Eine Ablehnung führt nichts aus.
  - Pfade außerhalb des Projekts werden abgelehnt.
  - Die Sitzung lässt sich nach einem Neustart fortsetzen.
- **Modelle.**
  - Für jeden Download gibt es eine Prüfsumme aus der Quelle (Hugging-Face-LFS-SHA-256).
  - Abbruch und Wiederaufnahme laufen per HTTP-Range.
  - Ein installiertes Modell antwortet über die eingebaute Laufzeit.
- **OpenDive.**
  - Eine Frage nach der Reihenfolge wird aus der Zeitleiste beantwortet.
  - Stopp beendet alle Tracks, und der Status zeigt „keine Freigabe“.
- **Browser.**
  - Lesen, Navigation per Elementreferenz und Tabellen-CSV funktionieren ohne Screenshot.
  - Die Skriptausführung zeigt Code und Ziel-Tab vor der Freigabe.

## 5. Quellen (Abruf 19.12.2026)

**Claude Code**
- code.claude.com/docs/en/ mit den Seiten overview, permission-modes, checkpointing, sandboxing, tools-reference, mcp, chrome, hooks, sub-agents, skills, model-config, worktrees, changelog [V]

**Codex**
- github.com/openai/codex [V]
- developers.openai.com/codex/… [S]

**OpenCode**
- github.com/sst/opencode leitet auf anomalyco/opencode um [V]
- opencode.ai/docs [S]

**Grok Build**
- raw.githubusercontent.com/xai-org/grok-build/main/README.md [V]
- User-Guide 01–27 im selben Repo [V]
- x.ai/news/grok-build-cli [S]

**Antigravity**
- antigravity.google/docs (permissions, plans, browser-recordings) [S]
- antigravity.google/blog/introducing-google-antigravity-2 [S]
- techcrunch.com, 19.05.2026 [S]

**Microsoft 365**
- learn.microsoft.com: Word.FileSaveFormat, WdSaveFormat, Power Query upload-file, Power BI service-excel-workbook-files, Excel Chart.Export, SharePoint organization-page-templates [V]
- support.microsoft.com: Shortcut- und Formatseiten von Word, Excel, PowerPoint, Whiteboard, OneNote, Forms und Clipchamp [S]
- MC1213784 (Sway) [S]

**Adobe**
- helpx.adobe.com: Seiten zu Photoshop (undo-history, Web-Vergleich), Premiere (Export-Referenz), Media Encoder, Audition (Sample-Typen, Export), Illustrator (SVG-Optionen), Rush (Einstellung) [S]

**Apple**
- apple.com/newsroom/2026/01/introducing-apple-creator-studio… (Start 28.01.2026, 12,99 $ pro Monat) [S]
- support.apple.com/en-ca/125029 [S]
- Newsroom vom 30.06.2026 [S]

**Electron und Web**
- github.com/electron/electron, docs/api/session.md und desktop-capturer.md [V]
- github.com/mdn/content zu getDisplayMedia [V]

---

## 6. Tiefenrecherche, Runde 2 (19.12.2026)

Nach Rückmeldung des Auftraggebers haben die beiden Sonnet-Agenten weiter recherchiert. Die Volltexte stehen in `docs/recherche/`:

| Datei | Inhalt | Umfang |
|---|---|---|
| `apple-glas-design.md` | Liquid Glass (HIG Materials, Toolbars, Sidebars, Scroll-Views), Konzentrizität, Typoskala, Bewegung, Fensteraufbau von Final Cut Pro, Logic Pro, Pixelmator Pro, Keynote und Freeform, Umsetzung im Web, Design-Tokens | ca. 5.900 Wörter |
| `kreativ-shortcuts.md` | Final Cut Pro, Logic Pro, Pixelmator Pro und Keynote [V]; Photoshop, Premiere, Audition und Illustrator direkt von helpx.adobe.com [V-A]; Undo- und Exportwerte | ca. 7.500 Wörter |
| `m365-word.md`, `m365-excel.md`, `m365-powerpoint.md`, `m365-forms.md`, `m365-whiteboard.md`, `m365-onenote.md`, `m365-diagramme.md`, `m365-sharepoint-sites.md`, `m365-clipchamp.md` | Funktionsinventar je Menüband mit Status, Quelle und Priorität P1–P3; offizielle Shortcut-Tabellen (Windows, macOS, Web); Undo; Formate; Barrierefreiheit; „Mehr als M365“ | ca. 950 Funktionszeilen, über 2.500 Shortcut-Zeilen |
| `agenten-nachtrag.md` | OpenCode v2.6.4 nachverifiziert, Codex-Release-Notizen 0.179.0, Claude Code 2.1.353 | |
| `laufzeiten.md` | Bezugswege und Plattformen der lokalen Laufzeiten | |

### 6.1 Geprüfte Kernaussagen (eigene Stichproben)
- **Clear-Glas:** Die HIG empfiehlt über hellem Inhalt eine dunkle Dimmschicht mit 35 % Deckkraft. Wörtlich bestätigt in `developer.apple.com/tutorials/data/design/human-interface-guidelines/materials.json`.
- **Undo in Word, Excel und PowerPoint (Desktop):** Standard 100 Schritte, Registrywert `UndoHistory`, belegt von Sonnet A.
- **Undo in Photoshop und Illustrator:**
  - Photoshop: Standard 20, Maximum 1.000 Protokollobjekte [V-A].
  - Illustrator: Standard 100 History-Zustände [V-A].
- **Glas im Browser:** In Chromium/Electron funktioniert `backdrop-filter` mit SVG-Displacement. Safari zeichnet `backdrop-filter: url()` nicht. Eigener Prototyp im Scratchpad, Befund deckt sich mit Sonnet B.

### 6.2 Produktentscheidungen aus Runde 2
1. **Zwei Ebenen.**
   - Unten liegt eine flache, ruhige Arbeitsfläche: Canvas, Timeline, Raster und Seite haben **kein Glas** (HIG: Glas nur in der Funktionsebene).
   - Darüber schweben Inseln mit Abstand 10 px: Seitenleiste, Werkzeugleiste und Inspektor.
   - Die Werkzeugleiste hat höchstens drei Capsule-Gruppen (Leading, Center, Trailing). Die getönte Primäraktion sitzt trailing.
2. **Konzentrische Radien:** Fenster 28 px, Insel `max(28 − 10, 12)` = 18 px, innere Controls `max(18 − 8, 8)` = 10 px. Große Controls und Gruppen sind Capsules.
3. **Glasstufen:**
   - T0: opak, für „Transparenz reduzieren“ (In-App-Schalter, weil Safari die Medienabfrage nicht kennt).
   - T1: Blur 16 bis 28 px mit Sättigung 180/160 % und Lichtkanten.
   - T2: Glanzlicht folgt dem Zeiger.
   - T3: SVG-Lichtbrechung, nur in Electron und Chromium, statisch, höchstens drei Flächen.
4. **Kein Glas auf Glas.** Elemente innerhalb einer Insel bekommen nur Füllung.
5. **Undo:** Standard 200 Schritte, in den Einstellungen bis 1.000 wählbar. Das ist mehr als der Desktop-Standard von Microsoft (100) und Photoshop (20). Verlaufsansicht mit benannten Schritten wie das Protokoll in Photoshop.
6. **Shortcuts:** Die Suite übernimmt die belegten Microsoft-Kürzel für Docs, Sheets, Slides, Notes und Boards und die belegten Adobe- und Apple-Kürzel für Pics, Vids, Sounds und Icons. Abweichungen sind dokumentiert. Konflikte mit Browser-Kürzeln (Strg+N, Strg+W, Strg+T) lösen sich im Desktop-Build auf. Im Web gibt es Alt-Varianten.
7. **Funktionsumfang:** Jede App setzt in dieser Lieferung die P1-Zeilen ihrer Recherche-Datei um, soweit sie im Browser ohne Server machbar sind. Den Stand je Zeile weist `docs/FUNKTIONSSTAND.md` aus.

### 6.3 Codex nachverifiziert (learn.chatgpt.com, 19.12.2026)
Diese Angaben ersetzen die [U]-Zellen der Codex-Spalte in Abschnitt 1. Details mit Quell-URLs stehen in `recherche/agenten-nachtrag.md` §2.

**Plan-Modus und Kontext**
- `/plan` startet den Plan-Modus, am Ende steht „clear context and implement“.
- AGENTS.md ist hierarchisch, mit `AGENTS.override.md`. Das Limit `project_doc_max_bytes` liegt bei 32 KiB.

**Freigaben und Sandbox**
- Freigaben: `on-request`, `never`, `granular`. `untrusted` wurde entfernt.
- In der Desktop-App gibt es „Approve for me“ (Auto-Review) und „Ask for approval“.
- Sandbox: `read-only`, `workspace-write`, `danger-full-access`. Das Netz ist standardmäßig aus.
- Plattform-Backends: Linux `bwrap` + `seccomp` (Landlock entfernt in 0.179.0), macOS Seatbelt, Windows MXC.

**Erweiterungen**
- Skills nach dem offenen Standard agentskills.io (`.agents/skills`). Die Startliste enthält nur Name und Ort, das Budget liegt bei 2 %.
- Hooks mit 14 Ereignissen, darunter PreToolUse, PermissionRequest und PostToolUse.
- MCP-Client über STDIO und Streamable HTTP mit OAuth. `codex mcp-server` wurde entfernt.

**Sitzungen und Modelle**
- Subagenten als TOML-Dateien. Worktrees über `/worktree`.
- `codex resume` und `codex fork`.
- `/model`, `/reasoning`, `/status` (Kontext und Limits).
- Dateicheckpoints oder Rewind sind nicht belegt.

**Browser und Computer Use**
- Browser in Web, Desktop und Cloud, nicht in der CLI.
- Computer Use in der Desktop-App (macOS, Windows).

**Folgerungen für OpenHarness**
1. Den Ordner `.agents/skills` zusätzlich lesen.
2. Für AGENTS.md ebenfalls ein Limit von 32 KiB anzeigen.
3. Die Skill-Liste im Systemprompt nur mit Name und Beschreibung führen und Inhalte erst bei Bedarf laden. Das ist bereits so geplant.
4. Die Freigabe-Stufe „Auto-Review“ wird nicht übernommen, weil der Prüfer selbst ein Modell wäre. Das ist eine bewusste Entscheidung für nachvollziehbare manuelle Freigaben.
