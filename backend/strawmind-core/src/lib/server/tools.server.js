// Werkzeuge für Chat und Agent. Jedes Werkzeug: Schema für das Modell + Ausführung im Backend.
import { ApiError, calculate, clip, htmlToText, nowIso, randomCode, slugify, safeJson, firstWhere, pageItems, addMinutes, str } from "@/lib/server/util.server";
import { checkLimit, record, requireFeature, unitCost } from "@/lib/server/plans.server";
import { WIDGET_GUIDE, normalizeSpec, saveWidget } from "@/lib/server/widgets.server";
import { uploadPrivate, uploadPublic, markdownToDocx, rowsToXlsx, csvToRows, markdownTableToRows, markdownToHtml, mimeOf, extOf } from "@/lib/server/files.server";
import { complete, parseArgs } from "@/lib/server/llm.server";

const S = (description, extra = {}) => ({ type: "string", description, ...extra });
const N = (description, extra = {}) => ({ type: "number", description, ...extra });
const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });

// ---------------- Gemeinsame Bausteine ----------------

async function saveMedia(t, kind, data) {
  try {
    return await t.ctx.sr.entities.Media.create({
      kind, owner_id: t.ctx.user.id, chat_id: t.chatId || "", task_id: t.task?.id || "", ...data,
    });
  } catch { return null; }
}

async function saveCloudFile(t, name, bytesOrText, source) {
  const mime = mimeOf(name);
  const data = typeof bytesOrText === "string" ? new TextEncoder().encode(bytesOrText) : bytesOrText;
  const sizeMb = data.length / 1048576;
  if (!t.ctx.unlimited && sizeMb > Number(t.ctx.limits.file_mb || 5)) throw new ApiError(413, `Datei zu groß für den Plan (${t.ctx.limits.file_mb} MB).`, "limit");
  const file_uri = await uploadPrivate(t.ctx.sr, name, data, mime);
  const rec = await t.ctx.sr.entities.CloudFile.create({ name, mime, size: data.length, file_uri, folder: t.task ? "Agent" : "Chat", source, owner_id: t.ctx.user.id });
  return rec;
}

function card(t, c) {
  t.cards.push(c);
  return c;
}

// ---------------- Agent-Arbeitsordner ----------------

async function findFile(t, path) {
  return firstWhere(t.ctx.sr.entities.AgentFile, { task_id: t.task.id, path: normPath(path) });
}
const normPath = (p) => String(p || "").trim().replace(/^\/+/, "").replace(/\.\.+/g, ".").slice(0, 200) || "datei.txt";

// ---------------- Werkzeugdefinitionen ----------------

export const TOOLS = {
  calculate: {
    scope: ["chat", "agent", "sub"],
    label: "Rechnet",
    description: "Berechnet einen mathematischen Ausdruck exakt (+ - * / ^ %, Klammern, sqrt, sin, cos, tan, ln, log, exp, round, min, max, pi, e, Fakultät !). Nutze es für jede Rechnung, deren Ergebnis stimmen muss.",
    parameters: obj({ expression: S("Der Ausdruck, z. B. '(3,5*12)^2 / sqrt(7)'") }, ["expression"]),
    async run(a) {
      try {
        const v = calculate(a.expression);
        return { content: `${a.expression} = ${Number.isFinite(v) ? +v.toPrecision(15) : v}` };
      } catch (e) {
        return { content: `Fehler: ${e.message}` };
      }
    },
  },

  web_search: {
    scope: ["chat", "agent", "sub"],
    label: "Recherchiert im Web",
    description: "Sucht aktuelle Informationen im Web und liefert eine Zusammenfassung mit Quellen. Nutze verschiedene, präzise Suchbegriffe.",
    parameters: obj({ query: S("Suchanfrage"), focus: S("Worauf es ankommt (optional)") }, ["query"]),
    async run(a, t) {
      const units = unitCost(t.ctx, "research");
      const d = await checkLimit(t.ctx, "research", units);
      const res = await t.ctx.sr.integrations.Core.InvokeLLM({
        prompt: `Recherchiere im Web: ${a.query}\n${a.focus ? "Schwerpunkt: " + a.focus + "\n" : ""}Antworte auf Deutsch mit den wichtigsten Fakten (mit Datum, wenn zeitabhängig) und nenne die Quellen mit URL. Erfinde keine Quellen.`,
        add_context_from_internet: true,
        model: t.ctx.models.research,
        response_json_schema: {
          type: "object",
          properties: {
            answer: { type: "string" },
            sources: { type: "array", items: { type: "object", properties: { title: { type: "string" }, url: { type: "string" } } } },
          },
        },
      });
      await record(t.ctx, "research", units, { ref: a.query.slice(0, 80) }, d);
      const r = safeJson(res, {}) || {};
      const sources = (r.sources || []).filter((s) => s?.url).slice(0, 8);
      if (t.mode === "chat" && sources.length) card(t, { type: "sources", query: a.query, sources });
      return { content: `${r.answer || ""}\n\nQuellen:\n${sources.map((s) => `- ${s.title || s.url}: ${s.url}`).join("\n")}` };
    },
  },

  fetch_url: {
    scope: ["chat", "agent", "sub"],
    label: "Liest eine Webseite",
    description: "Lädt eine Webseite und gibt ihren Text zurück (ohne HTML). Für Details aus einer bestimmten Quelle.",
    parameters: obj({ url: S("Vollständige https-URL"), max_chars: N("Höchstzahl Zeichen, Standard 12000") }, ["url"]),
    async run(a) {
      if (!/^https?:\/\//i.test(a.url || "")) return { content: "Fehler: Ungültige URL." };
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 15000);
      try {
        const res = await fetch(a.url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; StrawMindBot/2.0)" }, signal: ctrl.signal, redirect: "follow" });
        const type = res.headers.get("content-type") || "";
        if (!res.ok) return { content: `Fehler: Seite antwortet mit ${res.status}.` };
        if (!/text|json|xml/.test(type)) return { content: `Die Seite ist keine Textseite (${type}).` };
        const raw = await res.text();
        const title = (raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "").trim();
        const text = /html/.test(type) ? htmlToText(raw) : raw;
        const max = Math.min(Number(a.max_chars) || 12000, 30000);
        return { content: `Titel: ${title}\nURL: ${a.url}\n\n${clip(text, max)}` };
      } catch (e) {
        return { content: `Fehler beim Laden: ${e.message}` };
      } finally {
        clearTimeout(timer);
      }
    },
  },

  generate_image: {
    scope: ["chat", "agent"],
    label: "Erstellt ein Bild",
    description: "Erzeugt ein Bild per KI. Prompt ausführlich auf Englisch (Motiv, Stil, Licht, Perspektive, Farben). Optional Referenzbilder.",
    parameters: obj({
      prompt: S("Ausführlicher Bild-Prompt auf Englisch"),
      aspect_ratio: S("Seitenverhältnis", { enum: ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "21:9"] }),
      reference_urls: { type: "array", items: { type: "string" }, description: "Optionale Referenzbild-URLs" },
      title: S("Kurzer deutscher Titel"),
      save_as: S("Nur Agent: Pfad im Arbeitsordner, z. B. bilder/titel.png"),
    }, ["prompt"]),
    async run(a, t) {
      if (t.ctx.user.kids_mode && /blut|waffe|gewalt|nackt|horror/i.test(a.prompt)) return { content: "Dieses Bild passt nicht in den Kindermodus." };
      const units = unitCost(t.ctx, "image");
      const d = await checkLimit(t.ctx, "image", units);
      const refs = (a.reference_urls || t.attachmentUrls || []).filter(Boolean).slice(0, 3);
      const ratio = a.aspect_ratio || "1:1";
      const res = await t.ctx.sr.integrations.Core.GenerateImage({
        prompt: `${a.prompt}. Aspect ratio ${ratio}.`,
        ...(refs.length ? { existing_image_urls: refs } : {}),
      });
      await record(t.ctx, "image", units, { ref: clip(a.prompt, 80) }, d);
      const title = a.title || clip(a.prompt, 60);
      const m = await saveMedia(t, "image", { title, prompt: a.prompt, url: res.url, mime: "image/png", meta: { aspect_ratio: ratio } });
      if (t.task && a.save_as) {
        await t.ctx.sr.entities.AgentFile.create({ task_id: t.task.id, owner_id: t.ctx.user.id, path: normPath(a.save_as), url: res.url, mime: "image/png" });
      }
      card(t, { type: "image", url: res.url, title, aspect_ratio: ratio, media_id: m?.id });
      return { content: `Bild erstellt: ${res.url}` };
    },
  },

  generate_video: {
    scope: ["chat", "agent"],
    label: "Erstellt ein Video",
    description: "Erzeugt ein kurzes KI-Video (4–8 Sekunden). Prompt ausführlich auf Englisch: Szene, Bewegung, Kamera, Stimmung. Teuer – nur wenn ausdrücklich ein Video gewünscht ist.",
    parameters: obj({
      prompt: S("Video-Prompt auf Englisch"),
      aspect_ratio: S("Format", { enum: ["16:9", "9:16"] }),
      duration: N("Sekunden: 4, 6 oder 8"),
      title: S("Kurzer deutscher Titel"),
    }, ["prompt"]),
    async run(a, t) {
      if (t.ctx.user.kids_mode) return { content: "Videos sind im Kindermodus ausgeschaltet." };
      requireFeature(t.ctx, "video", "Videos");
      const duration = [4, 6, 8].includes(Number(a.duration)) ? Number(a.duration) : 6;
      const units = unitCost(t.ctx, `video:${duration}`);
      const d = await checkLimit(t.ctx, "video", units);
      const res = await t.ctx.sr.integrations.Core.GenerateVideo({ prompt: a.prompt, aspect_ratio: a.aspect_ratio === "9:16" ? "9:16" : "16:9", duration });
      await record(t.ctx, "video", units, { ref: clip(a.prompt, 80) }, d);
      const title = a.title || clip(a.prompt, 60);
      const m = await saveMedia(t, "video", { title, prompt: a.prompt, url: res.url, mime: "video/mp4" });
      card(t, { type: "video", url: res.url, title, media_id: m?.id });
      return { content: `Video erstellt: ${res.url}` };
    },
  },

  speak: {
    scope: ["chat", "agent"],
    label: "Spricht den Text ein",
    description: "Wandelt Text in gesprochene Sprache um (MP3). Stimmen: river (ruhig), honey (warm), sunny (lebhaft), storm (autoritär), spark (energetisch).",
    parameters: obj({ text: S("Vorlesetext, höchstens 5000 Zeichen"), voice: S("Stimme", { enum: ["river", "honey", "sunny", "storm", "spark"] }), title: S("Kurzer Titel") }, ["text"]),
    async run(a, t) {
      requireFeature(t.ctx, "speech", "Sprachausgabe");
      const units = unitCost(t.ctx, "speech");
      const d = await checkLimit(t.ctx, "speech", units);
      const voice = a.voice || t.voice || t.ctx.user.voice || "river";
      const res = await t.ctx.sr.integrations.Core.GenerateSpeech({ text: str(a.text, 5000), voice });
      await record(t.ctx, "speech", units, { ref: clip(a.text, 60) }, d);
      const title = a.title || clip(a.text, 50);
      const m = await saveMedia(t, "audio", { title, prompt: clip(a.text, 300), url: res.url, mime: "audio/mpeg", meta: { voice } });
      card(t, { type: "audio", url: res.url, title, voice, media_id: m?.id });
      return { content: `Sprachaufnahme erstellt: ${res.url}` };
    },
  },

  compose_song: {
    scope: ["chat"],
    label: "Komponiert einen Song",
    description: "Komponiert einen kurzen Song: Melodie (Noten C3–E5 mit Länge in Schlägen) und Tempo, dazu gesprochener/gesungener Text. Die App spielt die Melodie mit einem Synthesizer zur Stimme.",
    parameters: obj({
      title: S("Songtitel"),
      bpm: N("Tempo 60–140"),
      notes: { type: "array", description: "Melodie, 16–48 Noten", items: obj({ note: S("Note, z. B. C4, F#4, Bb3 oder R für Pause"), beats: N("Länge in Schlägen, z. B. 0.5, 1, 2") }, ["note", "beats"]) },
      lyrics: S("Songtext mit Strophe und Refrain"),
      mood: S("Stimmung", { enum: ["happy", "sad", "epic", "calm"] }),
    }, ["title", "bpm", "notes", "lyrics"]),
    async run(a, t) {
      requireFeature(t.ctx, "music", "Musik");
      const units = unitCost(t.ctx, "music");
      const d = await checkLimit(t.ctx, "music", units);
      await record(t.ctx, "music", units, { ref: clip(a.title, 60) }, d);
      const bpm = Math.min(140, Math.max(60, Number(a.bpm) || 90));
      const notes = (a.notes || []).slice(0, 64).map((n) => ({ note: str(n.note, 4), beats: Math.min(4, Math.max(0.25, Number(n.beats) || 1)) }));
      let url = null;
      try {
        const res = await t.ctx.sr.integrations.Core.GenerateSpeech({ text: str(a.lyrics, 2000), voice: a.mood === "epic" ? "storm" : "honey" });
        url = res.url;
      } catch { /* Melodie reicht notfalls */ }
      const m = await saveMedia(t, "music", { title: a.title, prompt: clip(a.lyrics, 300), url: url || "", meta: { bpm, notes, mood: a.mood || "happy", lyrics: str(a.lyrics, 3000) } });
      card(t, { type: "song", title: a.title, bpm, notes, lyrics: str(a.lyrics, 3000), mood: a.mood || "happy", voice_url: url, media_id: m?.id });
      return { content: `Song „${a.title}“ erstellt (${notes.length} Noten, ${bpm} BPM).` };
    },
  },

  make_podcast: {
    scope: ["chat", "agent"],
    label: "Produziert einen Podcast",
    description: "Spricht ein Podcast-Skript ein. Die App legt passende Hintergrundmusik nach Stimmung darunter.",
    parameters: obj({ title: S("Titel der Folge"), script: S("Gesprochenes Skript, höchstens 5000 Zeichen"), mood: S("Stimmung", { enum: ["calm", "happy", "sad", "epic"] }) }, ["title", "script"]),
    async run(a, t) {
      requireFeature(t.ctx, "speech", "Podcasts");
      const units = unitCost(t.ctx, "podcast");
      const d = await checkLimit(t.ctx, "podcast", units);
      const res = await t.ctx.sr.integrations.Core.GenerateSpeech({ text: str(a.script, 5000), voice: "storm" });
      await record(t.ctx, "podcast", units, { ref: clip(a.title, 60) }, d);
      const m = await saveMedia(t, "podcast", { title: a.title, prompt: clip(a.script, 300), url: res.url, mime: "audio/mpeg", meta: { mood: a.mood || "calm" } });
      card(t, { type: "podcast", url: res.url, title: a.title, mood: a.mood || "calm", media_id: m?.id });
      return { content: `Podcast „${a.title}“ erstellt: ${res.url}` };
    },
  },

  create_widget: {
    scope: ["chat", "agent"],
    label: "Baut ein Widget",
    description: `Baut ein ECHTES Widget für den Home-Bildschirm (oder Sperrbildschirm) von iPhone und iPad. Es erscheint sofort in WidgetGen und lässt sich über das Widget „Eigenes Widget“ auf den Bildschirm legen. Nutze das, wenn jemand ein Widget möchte.\n${WIDGET_GUIDE}`,
    parameters: obj({
      name: S("Kurzer Name des Widgets"),
      family: S("Größe", { enum: ["small", "medium", "large", "extraLarge", "rectangular", "circular"] }),
      html: S("Vollständiges HTML in genau dieser Größe (Aussehen, ohne Live-Werte)"),
      layers: {
        type: "array",
        description: "Live-Ebenen über dem HTML",
        items: obj({
          kind: S("Art", { enum: ["time", "date", "weekday", "battery", "countdown", "text", "greeting", "week"] }),
          position: S("Position", { enum: ["topLeading", "top", "topTrailing", "leading", "center", "trailing", "bottomLeading", "bottom", "bottomTrailing"] }),
          size: N("Schriftgröße in pt"),
          color: S("Farbe", { enum: ["ink", "white", "magenta", "berry", "yellow", "ivory", "blush"] }),
          weight: S("Strichstärke", { enum: ["ultraLight", "light", "regular", "semibold", "bold"] }),
          text: S("Text (bei text) oder Titel (bei countdown)"),
          target: S("Countdown-Ziel als ISO-Datum, z. B. 2026-12-24T18:00:00"),
        }, ["kind"]),
      },
    }, ["name", "family", "html"]),
    async run(a, t) {
      const units = unitCost(t.ctx, "widget_html");
      const d = await checkLimit(t.ctx, "widget_html", units);
      const spec = normalizeSpec(a);
      if (!/<(html|body|div|svg|style)/i.test(spec.html)) return { content: "Fehler: Das HTML fehlt oder ist ungültig." };
      const w = await saveWidget(t.ctx, spec);
      await record(t.ctx, "widget_html", units, { ref: w.id }, d);
      card(t, { type: "widget", widget_id: w.id, name: spec.name, family: spec.family, spec: w.spec });
      return { content: `Widget „${spec.name}“ (${spec.family}) gebaut und in WidgetGen gespeichert (ID ${w.id}). Zum Hinzufügen: Home-Bildschirm gedrückt halten → Bearbeiten → Widget hinzufügen → StrawMind → „Eigenes Widget“ → Widget gedrückt halten → Widget bearbeiten → „${spec.name}“ wählen.` };
    },
  },

  create_file: {
    scope: ["chat"],
    label: "Erstellt eine Datei",
    description: "Legt eine Datei zum Herunterladen an. Formate: docx (Inhalt als Markdown), xlsx (Inhalt als CSV oder Markdown-Tabelle; Formeln mit =), sowie Textformate wie txt, md, csv, json, html, py, js, swift, svg, ics.",
    parameters: obj({ filename: S("Dateiname mit Endung, z. B. bericht.docx"), content: S("Inhalt (siehe Formate)") }, ["filename", "content"]),
    async run(a, t) {
      const name = String(a.filename || "datei.txt").replace(/[\\/]/g, "-").slice(0, 120);
      const ext = extOf(name);
      let data = a.content || "";
      if (ext === "docx") data = markdownToDocx(a.content, name.replace(/\.docx$/i, ""));
      else if (ext === "xlsx") data = rowsToXlsx(/\|/.test(a.content) ? markdownTableToRows(a.content) : csvToRows(a.content));
      const rec = await saveCloudFile(t, name, data, "chat");
      card(t, { type: "file", name, mime: rec.mime, size: rec.size, file_id: rec.id });
      return { content: `Datei ${name} angelegt (${Math.round(rec.size / 102.4) / 10} KB).` };
    },
  },

  make_stl: {
    scope: ["chat", "agent"],
    label: "Baut ein 3D-Modell",
    description: "Legt ein 3D-Druck-Modell als ASCII-STL an. Maße in Millimetern, geschlossene Oberfläche.",
    parameters: obj({ name: S("Name ohne Endung"), stl: S("Vollständiger ASCII-STL-Inhalt (solid … endsolid)") }, ["name", "stl"]),
    async run(a, t) {
      if (!/solid[\s\S]*facet[\s\S]*endsolid/i.test(a.stl || "")) return { content: "Fehler: Kein gültiges ASCII-STL." };
      const name = slugify(a.name) + ".stl";
      const rec = await saveCloudFile(t, name, a.stl, "chat");
      if (t.mode === "chat") card(t, { type: "model3d", name, file_id: rec.id, stl: a.stl.length < 200000 ? a.stl : null });
      return { content: `3D-Modell ${name} angelegt.` };
    },
  },

  make_qr: {
    scope: ["chat"],
    label: "Erstellt einen QR-Code",
    description: "Erstellt einen QR-Code. Mit tracked=true wird ein Weiterleitungslink mit Scan-Zähler angelegt (nur für URLs).",
    parameters: obj({ data: S("Inhalt (URL oder Text)"), label: S("Bezeichnung"), tracked: { type: "boolean", description: "Scans zählen" } }, ["data"]),
    async run(a, t) {
      let data = str(a.data, 2000);
      let code = null;
      if (a.tracked && /^https?:\/\//i.test(data)) {
        code = randomCode(7);
        await t.ctx.sr.entities.QRLink.create({ code, target_url: data, label: a.label || data, scans: 0, owner_id: t.ctx.user.id });
        data = `${t.origin}/api/public/q/${code}`;
      }
      card(t, { type: "qr", data, label: a.label || "QR-Code", tracked: !!code, code });
      return { content: `QR-Code erstellt${code ? " (mit Scan-Zähler)" : ""}.` };
    },
  },

  set_timer: {
    scope: ["chat"],
    label: "Stellt einen Timer",
    description: "Stellt einen Timer in der App.",
    parameters: obj({ seconds: N("Dauer in Sekunden"), label: S("Bezeichnung") }, ["seconds"]),
    async run(a, t) {
      const seconds = Math.max(1, Math.min(86400, Math.round(Number(a.seconds) || 60)));
      card(t, { type: "timer", kind: "timer", seconds, label: a.label || "Timer" });
      return { content: `Timer über ${seconds} s gestellt.` };
    },
  },
  set_alarm: {
    scope: ["chat"],
    label: "Stellt einen Wecker",
    description: "Stellt einen Wecker in der App (Uhrzeit HH:mm, Ortszeit).",
    parameters: obj({ time: S("Uhrzeit HH:mm"), label: S("Bezeichnung") }, ["time"]),
    async run(a, t) {
      if (!/^\d{1,2}:\d{2}$/.test(a.time || "")) return { content: "Fehler: Uhrzeit bitte als HH:mm." };
      card(t, { type: "timer", kind: "alarm", time: a.time, label: a.label || "Wecker" });
      return { content: `Wecker auf ${a.time} gestellt.` };
    },
  },
  start_stopwatch: {
    scope: ["chat"],
    label: "Startet die Stoppuhr",
    description: "Startet eine Stoppuhr in der App.",
    parameters: obj({ label: S("Bezeichnung") }),
    async run(a, t) {
      card(t, { type: "timer", kind: "stopwatch", label: a.label || "Stoppuhr" });
      return { content: "Stoppuhr gestartet." };
    },
  },

  remember: {
    scope: ["chat", "agent"],
    label: "Merkt sich etwas",
    description: "Speichert einen dauerhaften Fakt über die Person (Vorlieben, Projekte, Namen), wenn sie das möchte oder es offensichtlich hilfreich ist. Keine Passwörter oder sensiblen Daten.",
    parameters: obj({ fact: S("Der Fakt in einem kurzen Satz") }, ["fact"]),
    async run(a, t) {
      if (t.ctx.user.memory_enabled === false) return { content: "Die Person hat das Gedächtnis ausgeschaltet. Nichts gespeichert." };
      const text = str(a.fact, 300);
      await t.ctx.sr.entities.Memory.create({ text, source: "ai", owner_id: t.ctx.user.id });
      if (t.mode === "chat") card(t, { type: "memory", text });
      return { content: `Gemerkt: ${text}` };
    },
  },

  create_note: {
    scope: ["chat", "agent"],
    label: "Legt eine Notiz an",
    description: "Legt eine Notiz in StrawNotes an.",
    parameters: obj({ title: S("Titel"), body: S("Inhalt (Markdown)"), tags: { type: "array", items: { type: "string" } } }, ["title", "body"]),
    async run(a, t) {
      const n = await t.ctx.sr.entities.Note.create({ title: str(a.title, 200), body: str(a.body, 20000), tags: (a.tags || []).slice(0, 8), owner_id: t.ctx.user.id });
      if (t.mode === "chat") card(t, { type: "note", id: n.id, title: n.title });
      return { content: `Notiz „${n.title}“ angelegt.` };
    },
  },

  create_event: {
    scope: ["chat", "agent"],
    label: "Trägt einen Termin ein",
    description: "Trägt einen Termin in StrawDate ein.",
    parameters: obj({ title: S("Titel"), date: S("Datum YYYY-MM-DD"), time: S("Uhrzeit HH:mm (optional)"), note: S("Notiz (optional)") }, ["title", "date"]),
    async run(a, t) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(a.date || "")) return { content: "Fehler: Datum bitte als YYYY-MM-DD." };
      const e = await t.ctx.sr.entities.CalEvent.create({ title: str(a.title, 200), date: a.date, time: a.time || "", note: str(a.note, 2000), all_day: !a.time, owner_id: t.ctx.user.id });
      if (t.mode === "chat") card(t, { type: "event", id: e.id, title: e.title, date: e.date, time: e.time });
      return { content: `Termin „${e.title}“ am ${e.date}${e.time ? " um " + e.time : ""} eingetragen.` };
    },
  },

  show_chart: {
    scope: ["chat"],
    label: "Zeichnet ein Diagramm",
    description: "Zeigt ein Diagramm in der App (Balken, Linie oder Kreis).",
    parameters: obj({
      type: S("Art", { enum: ["bar", "line", "pie"] }),
      title: S("Titel"),
      labels: { type: "array", items: { type: "string" } },
      series: { type: "array", items: obj({ name: S("Name der Reihe"), values: { type: "array", items: { type: "number" } } }, ["name", "values"]) },
      unit: S("Einheit (optional)"),
    }, ["type", "labels", "series"]),
    async run(a, t) {
      card(t, { type: "chart", chart: a.type, title: a.title || "", labels: (a.labels || []).slice(0, 60), series: (a.series || []).slice(0, 6), unit: a.unit || "" });
      return { content: "Diagramm angezeigt." };
    },
  },

  show_map: {
    scope: ["chat"],
    label: "Zeigt eine Karte",
    description: "Zeigt einen Ort auf einer Karte (Koordinaten nötig).",
    parameters: obj({ title: S("Ortsname"), lat: N("Breitengrad"), lng: N("Längengrad"), zoom: N("Zoom 1–18") }, ["title", "lat", "lng"]),
    async run(a, t) {
      card(t, { type: "map", title: a.title, lat: Number(a.lat), lng: Number(a.lng), zoom: Number(a.zoom) || 12 });
      return { content: "Karte angezeigt." };
    },
  },

  show_weather: {
    scope: ["chat"],
    label: "Zeigt das Wetter",
    description: "Zeigt eine Wetterkarte für eine Stadt (die App lädt aktuelle Werte).",
    parameters: obj({ city: S("Stadt") }, ["city"]),
    async run(a, t) {
      card(t, { type: "weather", city: str(a.city, 80) });
      return { content: `Wetterkarte für ${a.city} angezeigt. Die aktuellen Werte sieht die Person in der Karte.` };
    },
  },

  create_app: {
    scope: ["chat", "agent"],
    label: "Baut eine Web-App",
    description: "Speichert eine vollständige Web-App (eine HTML-Datei) unter „Meine Apps“. Chat: html direkt übergeben. Agent: path einer Datei im Arbeitsordner.",
    parameters: obj({
      title: S("Name der App"),
      description: S("Was die App kann (1–2 Sätze)"),
      html: S("Vollständiges HTML-Dokument (Chat)"),
      path: S("Pfad der HTML-Datei im Arbeitsordner (Agent)"),
      publish: { type: "boolean", description: "Öffentlich teilen (Link für alle)" },
    }, ["title"]),
    async run(a, t) {
      if (!t.ctx.unlimited) {
        const allowed = Number(t.ctx.limits.apps || 0);
        if (allowed <= 0) throw new ApiError(403, "Apps sind ab dem Plus-Plan verfügbar.", "plan");
        const mine = pageItems(await t.ctx.sr.entities.UserApp.filter({ owner_id: t.ctx.user.id }, { limit: 100 }));
        if (mine.length >= allowed) throw new ApiError(429, `App-Limit erreicht (${allowed}).`, "limit");
      }
      let html = a.html || "";
      if (!html && a.path && t.task) html = (await findFile(t, a.path))?.content || "";
      if (!/<html|<!doctype/i.test(html)) return { content: "Fehler: Kein vollständiges HTML-Dokument übergeben." };
      const slugBase = slugify(a.title);
      const slug = `${slugBase}-${randomCode(4).toLowerCase()}`;
      const html_url = await uploadPublic(t.ctx.sr, `${slug}.html`, html, "text/html");
      const app = await t.ctx.sr.entities.UserApp.create({ slug, title: str(a.title, 80), description: str(a.description, 400), html_url, is_published: !!a.publish, owner_id: t.ctx.user.id });
      await saveMedia(t, "app", { title: app.title, url: html_url, meta: { app_id: app.id, slug } });
      card(t, { type: "app", id: app.id, title: app.title, description: app.description, url: html_url, public_url: `${t.origin}/api/public/app/${slug}`, published: app.is_published });
      return { content: `App „${app.title}“ gespeichert.${app.is_published ? " Öffentlicher Link: " + t.origin + "/api/public/app/" + slug : ""}` };
    },
  },

  create_survey: {
    scope: ["chat"],
    label: "Erstellt eine Umfrage",
    description: "Erstellt eine Umfrage mit Teilen-Link. Fragetypen: single (eine Antwort), multi (mehrere), text (Freitext).",
    parameters: obj({
      title: S("Titel"),
      description: S("Beschreibung"),
      questions: { type: "array", items: obj({ text: S("Frage"), type: S("Typ", { enum: ["single", "multi", "text"] }), options: { type: "array", items: { type: "string" } } }, ["text", "type"]) },
    }, ["title", "questions"]),
    async run(a, t) {
      requireFeature(t.ctx, "surveys", "Umfragen");
      const questions = (a.questions || []).slice(0, 30).map((q, i) => ({ id: `q${i + 1}`, text: str(q.text, 300), type: ["single", "multi", "text"].includes(q.type) ? q.type : "single", options: (q.options || []).slice(0, 12).map((o) => str(o, 120)) }));
      const share_code = randomCode(6);
      const s = await t.ctx.sr.entities.Survey.create({ title: str(a.title, 120), description: str(a.description, 600), questions, share_code, is_active: true, owner_id: t.ctx.user.id });
      const url = `${t.origin}/survey/${share_code}`;
      card(t, { type: "survey", id: s.id, title: s.title, code: share_code, url, questions: questions.length });
      return { content: `Umfrage erstellt. Link: ${url}` };
    },
  },

  identify_plant: {
    scope: ["chat"],
    label: "Bestimmt die Pflanze",
    description: "Bestimmt eine Pflanze auf dem angehängten Foto.",
    parameters: obj({ image_url: S("Bild-URL (leer lassen = angehängtes Foto)") }),
    async run(a, t) {
      const url = a.image_url || t.attachmentUrls?.[0];
      if (!url) return { content: "Fehler: Kein Foto vorhanden. Bitte ein Pflanzenfoto anhängen." };
      const res = await t.ctx.sr.integrations.Core.InvokeLLM({
        prompt: "Bestimme die Pflanze auf dem Foto. Antworte auf Deutsch. Wenn keine Pflanze zu sehen ist, setze identified=false.",
        file_urls: [url],
        model: t.ctx.models.vision,
        response_json_schema: {
          type: "object",
          properties: {
            identified: { type: "boolean" }, name: { type: "string" }, scientific: { type: "string" }, confidence: { type: "number" },
            family: { type: "string" }, origin: { type: "string" }, description: { type: "string" }, water: { type: "string" },
            light: { type: "string" }, temperature: { type: "string" }, soil: { type: "string" }, toxic: { type: "string" },
            alternatives: { type: "array", items: { type: "string" } },
          },
        },
      });
      const p = safeJson(res, {}) || {};
      card(t, { type: "plant", image_url: url, ...p });
      return { content: JSON.stringify(p).slice(0, 2500) };
    },
  },

  start_agent: {
    scope: ["chat"],
    label: "Startet den Agenten",
    description: "Übergibt einen großen, mehrstufigen Auftrag an den StrawMind-Agenten, der selbstständig (auch über Stunden oder Tage) daran arbeitet: gründliche Recherchen, lange Dokumente, Präsentationen, komplette Apps, Projekte mit vielen Schritten.",
    parameters: obj({
      goal: S("Vollständige, präzise Beschreibung des Auftrags inkl. aller Wünsche der Person"),
      title: S("Kurzer Titel"),
      kind: S("Art", { enum: ["general", "research", "document", "presentation", "app"] }),
    }, ["goal", "title"]),
    async run(a, t) {
      const { createAgentTask } = await import("@/lib/server/agent.server");
      const task = await createAgentTask(t.ctx, { goal: a.goal, title: a.title, kind: a.kind || "general", chatId: t.chatId });
      card(t, { type: "agent", task_id: task.id, title: task.title, kind: task.kind, status: task.status });
      return { content: `Agent gestartet: „${task.title}“. Er arbeitet im Agenten-Tab weiter.` };
    },
  },

  // ---------------- Nur Agent ----------------

  todo_write: {
    scope: ["agent"],
    label: "Aktualisiert den Plan",
    description: "Schreibt den kompletten Arbeitsplan (ersetzt den alten). Genau ein Punkt 'in_progress'. Status: pending, in_progress, done.",
    parameters: obj({ todos: { type: "array", items: obj({ text: S("Schritt"), status: S("Status", { enum: ["pending", "in_progress", "done"] }) }, ["text", "status"]) } }, ["todos"]),
    async run(a, t) {
      t.task.todos = (a.todos || []).slice(0, 40).map((x, i) => ({ id: i + 1, text: str(x.text, 200), status: ["pending", "in_progress", "done"].includes(x.status) ? x.status : "pending" }));
      t.dirty.todos = true;
      const done = t.task.todos.filter((x) => x.status === "done").length;
      return { content: `Plan gespeichert (${done}/${t.task.todos.length} erledigt).` };
    },
  },

  file_write: {
    scope: ["agent"],
    label: "Schreibt eine Datei",
    description: "Schreibt eine Textdatei in den Arbeitsordner (überschreibt sie). Für Markdown, HTML, CSV, Code, Notizen.",
    parameters: obj({ path: S("Pfad, z. B. bericht.md oder app/index.html"), content: S("Vollständiger Inhalt") }, ["path", "content"]),
    async run(a, t) {
      const path = normPath(a.path);
      const content = String(a.content ?? "");
      if (content.length > 400000) return { content: "Fehler: Datei zu groß (höchstens 400.000 Zeichen). Teile sie auf." };
      const ex = await findFile(t, path);
      if (ex) await t.ctx.sr.entities.AgentFile.update(ex.id, { content, size: content.length, version: (ex.version || 1) + 1, mime: mimeOf(path) });
      else await t.ctx.sr.entities.AgentFile.create({ task_id: t.task.id, owner_id: t.ctx.user.id, path, content, size: content.length, mime: mimeOf(path) });
      t.emitFile?.(path);
      return { content: `${path} gespeichert (${content.length} Zeichen${ex ? ", Version " + ((ex.version || 1) + 1) : ""}).` };
    },
  },

  file_read: {
    scope: ["agent", "sub"],
    label: "Liest eine Datei",
    description: "Liest eine Datei aus dem Arbeitsordner, optional ab Zeile offset (1-basiert) und limit Zeilen.",
    parameters: obj({ path: S("Pfad"), offset: N("Startzeile"), limit: N("Zeilenzahl") }, ["path"]),
    async run(a, t) {
      const f = await findFile(t, a.path);
      if (!f) return { content: `Datei ${a.path} gibt es nicht.` };
      if (!f.content && f.url) return { content: `${f.path} ist eine Binärdatei: ${f.url}` };
      const lines = String(f.content || "").split("\n");
      const off = Math.max(1, Number(a.offset) || 1);
      const lim = Math.min(Number(a.limit) || 400, 1500);
      const part = lines.slice(off - 1, off - 1 + lim).map((l, i) => `${off + i}\t${l}`).join("\n");
      return { content: `${f.path} (${lines.length} Zeilen)\n${clip(part, 40000)}` };
    },
  },

  file_edit: {
    scope: ["agent"],
    label: "Bearbeitet eine Datei",
    description: "Ersetzt in einer Datei einen exakten Textabschnitt durch neuen Text. old muss genau einmal vorkommen (oder replace_all=true).",
    parameters: obj({ path: S("Pfad"), old: S("Exakter alter Text"), new: S("Neuer Text"), replace_all: { type: "boolean" } }, ["path", "old", "new"]),
    async run(a, t) {
      const f = await findFile(t, a.path);
      if (!f) return { content: `Datei ${a.path} gibt es nicht.` };
      const c = String(f.content || "");
      const count = c.split(a.old).length - 1;
      if (count === 0) return { content: "Fehler: Der alte Text kommt nicht vor. Lies die Datei erneut." };
      if (count > 1 && !a.replace_all) return { content: `Fehler: Der alte Text kommt ${count}-mal vor. Mach ihn eindeutiger oder setze replace_all.` };
      const next = a.replace_all ? c.split(a.old).join(a.new) : c.replace(a.old, a.new);
      await t.ctx.sr.entities.AgentFile.update(f.id, { content: next, size: next.length, version: (f.version || 1) + 1 });
      t.emitFile?.(f.path);
      return { content: `${f.path} geändert (${count} Stelle${count > 1 ? "n" : ""}).` };
    },
  },

  file_list: {
    scope: ["agent", "sub"],
    label: "Listet Dateien",
    description: "Listet alle Dateien im Arbeitsordner.",
    parameters: obj({}),
    async run(a, t) {
      const files = pageItems(await t.ctx.sr.entities.AgentFile.filter({ task_id: t.task.id }, { limit: 200, sort: "path" }));
      if (!files.length) return { content: "Der Arbeitsordner ist leer." };
      return { content: files.map((f) => `- ${f.path} (${f.url && !f.content ? "Datei" : f.size + " Zeichen"}, v${f.version || 1})`).join("\n") };
    },
  },

  file_delete: {
    scope: ["agent"],
    label: "Löscht eine Datei",
    description: "Löscht eine Datei aus dem Arbeitsordner.",
    parameters: obj({ path: S("Pfad") }, ["path"]),
    async run(a, t) {
      const f = await findFile(t, a.path);
      if (!f) return { content: `Datei ${a.path} gibt es nicht.` };
      await t.ctx.sr.entities.AgentFile.delete(f.id);
      return { content: `${f.path} gelöscht.` };
    },
  },

  export_file: {
    scope: ["agent"],
    label: "Exportiert ein Ergebnis",
    description: "Exportiert eine Datei aus dem Arbeitsordner als fertiges Ergebnis für die Person (StrawCloud). Formate: docx (aus Markdown), xlsx (aus CSV/Markdown-Tabelle), html (aus Markdown oder HTML), md, txt, csv, json und Code-Dateien.",
    parameters: obj({ path: S("Quelldatei im Arbeitsordner"), format: S("Zielformat", { enum: ["docx", "xlsx", "html", "md", "txt", "csv", "json", "original"] }), filename: S("Dateiname für die Person (optional)") }, ["path", "format"]),
    async run(a, t) {
      const f = await findFile(t, a.path);
      if (!f) return { content: `Datei ${a.path} gibt es nicht.` };
      const base = (a.filename || f.path.split("/").pop()).replace(/\.[^.]+$/, "");
      const content = String(f.content || "");
      let name; let data;
      if (a.format === "docx") { name = `${base}.docx`; data = markdownToDocx(content, base); }
      else if (a.format === "xlsx") { name = `${base}.xlsx`; data = rowsToXlsx(/\|/.test(content) ? markdownTableToRows(content) : csvToRows(content)); }
      else if (a.format === "html") { name = `${base}.html`; data = /<html|<!doctype/i.test(content) ? content : markdownToHtml(content, base); }
      else if (a.format === "original") { name = a.filename || f.path.split("/").pop(); data = content; }
      else { name = `${base}.${a.format}`; data = content; }
      const rec = await saveCloudFile(t, name, data, "agent");
      t.task.deliverables = [...(t.task.deliverables || []).filter((d) => d.name !== name), { name, file_id: rec.id, mime: rec.mime, size: rec.size, from: f.path }];
      t.dirty.deliverables = true;
      return { content: `Exportiert als ${name}.` };
    },
  },

  write_slides: {
    scope: ["agent"],
    label: "Gestaltet Folien",
    description: "Legt die Folien einer Präsentation an oder ersetzt sie. Jede Folie: Titel + HTML-Fragment (1280×720, siehe Anweisungen).",
    parameters: obj({
      title: S("Titel der Präsentation"),
      slides: { type: "array", items: obj({ title: S("Folientitel"), html: S("HTML-Fragment der Folie"), notes: S("Sprechernotizen") }, ["title", "html"]) },
    }, ["title", "slides"]),
    async run(a, t) {
      const slides = (a.slides || []).slice(0, 40).map((s) => ({ title: str(s.title, 120), html: str(s.html, 60000), notes: str(s.notes, 3000) }));
      let pres = await firstWhere(t.ctx.sr.entities.Presentation, { task_id: t.task.id });
      if (pres) pres = await t.ctx.sr.entities.Presentation.update(pres.id, { title: str(a.title, 120), slides, status: "ready" });
      else {
        pres = await t.ctx.sr.entities.Presentation.create({ title: str(a.title, 120), topic: clip(t.task.goal, 300), slides, status: "ready", task_id: t.task.id, owner_id: t.ctx.user.id });
        await saveMedia(t, "presentation", { title: pres.title, meta: { presentation_id: pres.id, slides: slides.length } });
      }
      t.task.deliverables = [...(t.task.deliverables || []).filter((d) => d.presentation_id !== pres.id), { name: `${pres.title} (Präsentation)`, presentation_id: pres.id, slides: slides.length }];
      t.dirty.deliverables = true;
      return { content: `${slides.length} Folien gespeichert.` };
    },
  },

  send_email: {
    scope: ["agent"],
    label: "Schickt eine E-Mail",
    description: "Schickt der Person (nur ihr selbst) eine E-Mail, z. B. mit Ergebnissen oder einer Erinnerung. Anhänge: Pfade aus dem Arbeitsordner (Text wird als .md angehängt).",
    parameters: obj({ subject: S("Betreff"), body: S("Text (Markdown)"), attach_paths: { type: "array", items: { type: "string" } } }, ["subject", "body"]),
    async run(a, t) {
      const attachments = [];
      for (const p of (a.attach_paths || []).slice(0, 3)) {
        const f = await findFile(t, p);
        if (f?.content) {
          const name = f.path.split("/").pop().replace(/\.[^.]+$/, "") + ".md";
          attachments.push({ filename: name, content: btoa(unescape(encodeURIComponent(f.content.slice(0, 2000000)))) });
        }
      }
      await t.ctx.sr.integrations.Core.SendEmail({
        to: t.ctx.user.email,
        subject: str(a.subject, 150),
        html: markdownToHtml(a.body, a.subject),
        from_name: "StrawMind Agent",
        ...(attachments.length ? { attachments } : {}),
      });
      return { content: `E-Mail an ${t.ctx.user.email} gesendet.` };
    },
  },

  ask_user: {
    scope: ["agent"],
    label: "Fragt nach",
    description: "Stellt der Person eine Frage und pausiert, bis sie antwortet. Nur wenn eine Entscheidung wirklich nötig ist.",
    parameters: obj({ question: S("Die Frage"), options: { type: "array", items: { type: "string" }, description: "Antwortmöglichkeiten (optional)" } }, ["question"]),
    async run(a, t) {
      t.task.pending_question = { question: str(a.question, 600), options: (a.options || []).slice(0, 6).map((o) => str(o, 120)), at: nowIso() };
      t.control = { status: "waiting" };
      return { content: "Frage gestellt. Warte auf Antwort." };
    },
  },

  wait: {
    scope: ["agent"],
    label: "Wartet",
    description: "Pausiert die Arbeit für eine bestimmte Zeit (z. B. um später erneut zu prüfen). minutes zwischen 5 und 10080 (7 Tage).",
    parameters: obj({ minutes: N("Minuten"), reason: S("Wofür gewartet wird") }, ["minutes", "reason"]),
    async run(a, t) {
      const minutes = Math.min(10080, Math.max(5, Number(a.minutes) || 60));
      t.control = { status: "sleeping", next_run_at: addMinutes(minutes) };
      return { content: `Pausiere ${minutes} Minuten: ${a.reason}` };
    },
  },

  delegate: {
    scope: ["agent"],
    label: "Gibt eine Teilaufgabe ab",
    description: "Lässt einen Hilfsagenten eine abgegrenzte Teilaufgabe erledigen (z. B. eine Recherche zu einem Unterthema) und liefert seinen Bericht zurück. Er kann im Web suchen, Seiten lesen, rechnen und deine Dateien lesen.",
    parameters: obj({ task: S("Genaue Teilaufgabe mit gewünschtem Ergebnisformat"), max_steps: N("Höchstzahl Schritte (Standard 6)") }, ["task"]),
    async run(a, t) {
      const tools = toolSchemas("sub", t.ctx);
      const msgs = [
        { role: "system", content: "Du bist ein Hilfsagent. Erledige genau die gestellte Teilaufgabe gründlich mit deinen Werkzeugen und gib am Ende einen klaren, faktentreuen Bericht mit Quellen zurück. Keine Rückfragen." },
        { role: "user", content: str(a.task, 4000) },
      ];
      const maxSteps = Math.min(10, Math.max(2, Number(a.max_steps) || 6));
      for (let i = 0; i < maxSteps; i++) {
        if (t.deadline && t.deadline - Date.now() < 45000) break;
        const units = unitCost(t.ctx, "delegate_step");
        await checkLimit(t.ctx, "delegate", units);
        const { message } = await complete(t.ctx.base44, { model: t.ctx.models.fast, messages: msgs, tools, maxTokens: 4000 });
        await record(t.ctx, "delegate", units, { model: t.ctx.models.fast, ref: "delegate" });
        msgs.push(message);
        if (!message.tool_calls?.length) return { content: `Bericht des Hilfsagenten:\n${message.content}` };
        for (const call of message.tool_calls) {
          const out = await runTool(call, { ...t, mode: "sub", cards: [] });
          msgs.push({ role: "tool", tool_call_id: call.id, content: clip(out.content, 12000) });
        }
      }
      const { message } = await complete(t.ctx.base44, { model: t.ctx.models.fast, messages: [...msgs, { role: "user", content: "Schreibe jetzt deinen Bericht mit dem bisherigen Stand." }], maxTokens: 3000, ...(t.deadline ? { signal: AbortSignal.timeout(Math.max(5000, t.deadline - Date.now())) } : {}) });
      return { content: `Bericht des Hilfsagenten:\n${message.content}` };
    },
  },

  finish: {
    scope: ["agent"],
    label: "Schließt ab",
    description: "Beendet die Aufgabe. Nur wenn das Ergebnis wirklich fertig und geprüft ist.",
    parameters: obj({ summary: S("Zusammenfassung für die Person: was entstanden ist, wichtigste Ergebnisse, Annahmen, offene Punkte (Markdown)"), result_paths: { type: "array", items: { type: "string" }, description: "Pfade der Ergebnisdateien im Arbeitsordner" } }, ["summary"]),
    async run(a, t) {
      t.task.result = str(a.summary, 20000);
      t.task.result_paths = (a.result_paths || []).slice(0, 20);
      t.control = { status: "done" };
      return { content: "Aufgabe abgeschlossen." };
    },
  },
};

// Welche Werkzeuge ein Modus bekommt.
const CHAT_MODE_TOOLS = {
  auto: null,
  image: ["generate_image"],
  video: ["generate_video"],
  research: ["web_search", "fetch_url", "calculate", "create_file"],
  math: ["calculate", "show_chart", "create_file"],
  code: ["calculate", "create_file", "create_app"],
  speech: ["speak"],
  music: ["compose_song"],
  podcast: ["make_podcast", "web_search"],
  stl: ["make_stl", "calculate"],
  plant: ["identify_plant"],
  app: ["create_app"],
  agent: ["start_agent"],
  pro: null,
};

const KIDS_BLOCK = new Set(["generate_video", "create_app", "start_agent", "web_search", "fetch_url", "create_survey", "make_qr", "make_stl", "compose_song", "make_podcast", "create_file"]);

export function toolNames(scope, ctx, mode = "auto") {
  let names = Object.entries(TOOLS).filter(([, d]) => d.scope.includes(scope)).map(([n]) => n);
  if (scope === "chat") {
    const only = CHAT_MODE_TOOLS[mode];
    if (only) names = names.filter((n) => only.includes(n) || ["remember", "calculate"].includes(n));
    if (ctx.user.kids_mode) names = names.filter((n) => !KIDS_BLOCK.has(n));
  }
  return names;
}

export function toolSchemas(scope, ctx, mode = "auto") {
  return toolNames(scope, ctx, mode).map((n) => ({
    type: "function",
    function: { name: n, description: TOOLS[n].description, parameters: TOOLS[n].parameters },
  }));
}

export function toolLabel(name) {
  return TOOLS[name]?.label || name;
}

// Führt einen Werkzeugaufruf aus. Fehler werden als Text an das Modell zurückgegeben.
export async function runTool(call, t) {
  const name = call?.function?.name;
  const def = TOOLS[name];
  if (!def) return { content: `Fehler: Werkzeug ${name} gibt es nicht.`, ok: false };
  const args = parseArgs(call);
  try {
    const res = await def.run(args, t);
    return { ...res, ok: !/^Fehler/.test(res.content || "") };
  } catch (e) {
    // Planfunktionen (403) gehen als Hinweis an das Modell zurück; nur ein aufgebrauchtes Kontingent (429) stoppt den Agenten.
    const known = e?.status === 429 || e?.status === 403 || e?.status === 413;
    const msg = known ? `Fehler: ${e.message}` : `Fehler bei ${name}: ${e?.message || e}`;
    return { content: msg, ok: false, limit: e?.status === 429 && e?.code === "limit" };
  }
}
