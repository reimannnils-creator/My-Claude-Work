// Beispieldaten für die öffentliche Demo (/demo) – ohne Anmeldung, ohne Server.
// Gleiche Inhalte wie der Demo-Modus der iOS-App.

const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const inDays = (d) => new Date(Date.now() + d * 86400000).toISOString();

export const TIERS = [
  { id: "mini", label: "StrawMind Mini", desc: "Blitzschnell und sparsam", cost: 2, allowed: true, needs: null },
  { id: "go", label: "StrawMind Go", desc: "Für den Alltag", cost: 3, allowed: true, needs: null },
  { id: "standard", label: "StrawMind", desc: "Klug und ausgewogen", cost: 8, allowed: true, needs: null },
  { id: "pro", label: "StrawMind Pro", desc: "Für schwierige Aufgaben", cost: 20, allowed: true, needs: "plus" },
  { id: "ultra", label: "StrawMind Ultra", desc: "Das stärkste Modell", cost: 35, allowed: true, needs: "pro" },
];

const ME = {
  user: { id: "demo-user", email: "alex@strawmind.net", full_name: "Alex Weber", display_name: "Alex", role: "user", kids_mode: false, voice: "river", ai_consent_at: ago(5000), memory_enabled: true },
  account: { plan: "pro", plan_label: "Pro", plan_source: "store", unlimited: false, limits: { label: "Pro", units_day: 170, units_week: 680, widgets: 20, video: true, speech: true, music: true, pro_model: true, ultra_model: true, agent_active: 10, cloud_mb: 5120, file_mb: 100 } },
  usage: {
    units_day: { used: 96, limit: 170, period: "day" }, units_week: { used: 412, limit: 680, period: "week" },
    kind_chat: { used: 214 }, kind_agent: { used: 160 }, kind_image: { used: 80 }, kind_research: { used: 40 }, kind_ask: { used: 18 },
  },
  unread_notifications: 2,
  tiers: TIERS,
  default_tier: "standard",
  units: {
    unit: { label: "Einheiten", short: "E", cent: 0.1, week_factor: 4 }, day_limit: 170, week_limit: 680,
    rows: [
      { group: "Chat", label: "Nachricht · StrawMind Mini", units: 2 }, { group: "Chat", label: "Nachricht · StrawMind Go", units: 3 },
      { group: "Chat", label: "Nachricht · StrawMind", units: 8 }, { group: "Chat", label: "Nachricht · StrawMind Pro", units: 20 },
      { group: "Chat", label: "Nachricht · StrawMind Ultra", units: 35 },
      { group: "Erstellen", label: "Bild", units: 40 }, { group: "Erstellen", label: "Video (4 / 6 / 8 Sekunden)", units: 240, note: "240 / 360 / 480" },
      { group: "Erstellen", label: "Vorlesen", units: 8 }, { group: "Erstellen", label: "Widget per KI", units: 10 },
      { group: "Werkzeuge", label: "Websuche", units: 10 }, { group: "Werkzeuge", label: "Web-App ändern", units: 20 },
      { group: "Agent", label: "Schritt · GPT-6 Luna", units: 5 }, { group: "Agent", label: "Schritt · Gemini 3.8 Flash", units: 6 },
      { group: "Agent", label: "Schritt · GPT-6 Sol", units: 25 }, { group: "Agent", label: "Schritt · Claude Sonnet 5", units: 55 },
      { group: "Agent", label: "Schritt · Claude Opus 5.5", units: 90 },
    ],
  },
};

const CHATS = [
  { id: "c1", title: "Photosynthese einfach erklärt", pinned: true, project_id: "p1", summary: "Erklärung mit Alltagsbeispiel und Quizfragen", updated_date: ago(12) },
  { id: "c2", title: "Zinseszins richtig rechnen", pinned: false, last_preview: "Nach 10 Jahren hast du 1.628,89 €.", updated_date: ago(95) },
  { id: "c3", title: "Sommerferien-Widget", pinned: false, last_preview: "Fertig – dein Countdown zählt jeden Tag live herunter.", updated_date: ago(60 * 26) },
  { id: "c4", title: "SwiftUI Liquid Glass Fragen", pinned: false, project_id: "p2", last_preview: "GlassEffectContainer bündelt mehrere …", updated_date: ago(60 * 50) },
  { id: "c5", title: "Minecraft-Addon Ideen", pinned: false, last_preview: "Drei Ideen für neue Mobs im End …", updated_date: ago(60 * 24 * 6) },
];

const PROJECTS = [
  { id: "p1", name: "Schule", symbol: "graduationcap" },
  { id: "p2", name: "StrawMind", symbol: "sparkles" },
];

const HOLIDAY_HTML = `<html><head><style>html,body{margin:0;width:170px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}body{background:linear-gradient(160deg,#FFEB00 0%,#FFF54A 50%,#FFFFA2 100%)}.s{position:absolute;left:-30px;bottom:-40px;width:150px;height:150px;border-radius:50%;background:radial-gradient(circle,#FFFDD5 0%,rgba(255,253,213,0) 70%)}.t{position:absolute;left:14px;top:14px;font-weight:300;font-size:13px;color:rgba(0,0,0,.65)}.w{position:absolute;right:12px;top:12px;width:34px;height:20px}</style></head><body><div class="s"></div><div class="t">Sommerferien</div><svg class="w" viewBox="0 0 34 20"><path d="M2 14c5-6 9-6 15 0s10 6 15 0" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="1.5"/></svg></body></html>`;
const MORNING_HTML = `<html><head><style>html,body{margin:0;width:364px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}body{background:linear-gradient(135deg,#FFFFA2 0%,#FFFDD5 45%,#FFC3E7 100%);position:relative}.sun{position:absolute;right:-30px;top:-40px;width:170px;height:170px;border-radius:50%;background:radial-gradient(circle,#FFF54A 0%,#FFFFA2 55%,rgba(255,255,162,0) 70%)}.ring{position:absolute;right:26px;top:34px;width:92px;height:92px;border-radius:50%;border:1.5px solid rgba(229,0,127,.35)}.day{position:absolute;left:16px;bottom:16px;color:#000}.day b{display:block;font-weight:200;font-size:26px;letter-spacing:-.5px}.day span{font-weight:300;font-size:12px;opacity:.6}</style></head><body><div class="sun"></div><div class="ring"></div><div class="day"><b>{{weekday}}</b><span>{{date}} · Guten Tag, {{name}}</span></div></body></html>`;
const FOCUS_HTML = `<html><head><style>html,body{margin:0;width:364px;height:382px;overflow:hidden;font-family:-apple-system,system-ui;background:#fff}.bg{position:absolute;inset:0;background:radial-gradient(circle at 80% 10%,#FFC3E7 0%,rgba(255,195,231,0) 45%),radial-gradient(circle at 10% 90%,#FFFFA2 0%,rgba(255,255,162,0) 50%)}h1{position:absolute;left:18px;top:96px;margin:0;font-weight:200;font-size:28px;letter-spacing:-.5px}ul{position:absolute;left:18px;top:142px;margin:0;padding:0;list-style:none;font-weight:300;font-size:14px}li{padding:9px 0;border-bottom:1px solid rgba(0,0,0,.08);width:320px}li i{display:inline-block;width:10px;height:10px;border-radius:50%;background:#FF009E;margin-right:10px}li.y i{background:#FFEB00}</style></head><body><div class="bg"></div><h1>Heute im Fokus</h1><ul><li><i></i>Latein Lektion 12</li><li class="y"><i></i>Präsentation Photosynthese</li><li><i></i>StrawMind Screenshots</li><li class="y"><i></i>Sport 18 Uhr</li></ul></body></html>`;
const WEEK_HTML = `<html><head><style>html,body{margin:0;width:170px;height:170px;overflow:hidden;font-family:-apple-system,system-ui}body{background:linear-gradient(135deg,#FF69C5 0%,#FF16A6 60%,#E5007F 100%)}.r{position:absolute;right:-26px;top:-26px;width:110px;height:110px;border-radius:50%;border:1.5px solid rgba(255,255,255,.35)}.r2{position:absolute;right:6px;top:6px;width:46px;height:46px;border-radius:50%;background:rgba(255,253,213,.35)}</style></head><body><div class="r"></div><div class="r2"></div></body></html>`;
const IPAD_HTML = `<html><head><style>html,body{margin:0;width:720px;height:338px;overflow:hidden;font-family:-apple-system,system-ui;background:#fff}.bg{position:absolute;inset:0;background:radial-gradient(circle at 90% 0%,#FFC3E7 0%,rgba(255,195,231,0) 40%),radial-gradient(circle at 0% 100%,#FFFFA2 0%,rgba(255,255,162,0) 45%)}.days{position:absolute;left:24px;right:24px;top:110px;display:flex;gap:10px}.d{flex:1;border-radius:16px;background:rgba(255,255,255,.75);border:1px solid rgba(0,0,0,.07);padding:12px 10px;height:170px;box-sizing:border-box}.d b{display:block;font-weight:300;font-size:13px;color:rgba(0,0,0,.55)}.d i{display:block;font-style:normal;font-weight:300;font-size:12px;margin-top:10px;padding:6px 8px;border-radius:9px;background:#FFFFA2}.d i.p{background:#FFC3E7}.today{border:1.5px solid #FF009E}</style></head><body><div class="bg"></div><div class="days"><div class="d today"><b>Mo</b><i>Latein 12</i><i class="p">Sport</i></div><div class="d"><b>Di</b><i class="p">Referat</i></div><div class="d"><b>Mi</b><i>Mathe</i><i>Chor</i></div><div class="d"><b>Do</b><i class="p">Bio-Quiz</i></div><div class="d"><b>Fr</b><i>Kino</i></div></div></body></html>`;

const L = (kind, position, size, extra = {}) => ({ id: `${kind}-${position}`, kind, position, size, weight: "ultraLight", color: "ink", text: "", ...extra });

const HOLIDAY = { name: "Sommerferien", family: "small", background: "html", html: HOLIDAY_HTML, layers: [L("countdown", "bottomLeading", 34, { text: "noch", target: inDays(12) })] };
const WIDGETS = [
  { id: "demo-1", name: "Guten Morgen", family: "medium", spec: { name: "Guten Morgen", family: "medium", background: "html", html: MORNING_HTML, layers: [L("time", "topLeading", 40), L("battery", "topTrailing", 12, { weight: "light" })] }, updated_date: ago(30) },
  { id: "demo-6", name: "Meine Woche", family: "extraLarge", spec: { name: "Meine Woche", family: "extraLarge", background: "html", html: IPAD_HTML, layers: [L("greeting", "topLeading", 30), L("date", "topTrailing", 15, { weight: "light" }), L("time", "bottomTrailing", 14, { weight: "light" })] }, updated_date: ago(50) },
  { id: "demo-2", name: "Fokus", family: "large", spec: { name: "Fokus", family: "large", background: "html", html: FOCUS_HTML, layers: [L("time", "topLeading", 44), L("date", "topTrailing", 13, { weight: "light" })] }, updated_date: ago(80) },
  { id: "demo-3", name: "Sommerferien", family: "small", spec: HOLIDAY, updated_date: ago(60 * 26) },
  { id: "demo-5", name: "Woche", family: "small", spec: { name: "Woche", family: "small", background: "html", html: WEEK_HTML, layers: [L("weekday", "topLeading", 15, { weight: "light", color: "white" }), L("week", "bottomLeading", 34, { color: "white" })] }, updated_date: ago(60 * 30) },
  { id: "demo-4", name: "Prüfung", family: "rectangular", spec: { name: "Prüfung", family: "rectangular", background: "color", colors: [0], layers: [L("countdown", "leading", 22, { text: "Mathe-Prüfung", target: inDays(3), weight: "light", color: "white" }), L("battery", "trailing", 12, { weight: "light", color: "white" })] }, updated_date: ago(60 * 40) },
];

const CONVERSATIONS = {
  ad: [
    { id: "a1", role: "user", text: "Warum ist der Himmel eigentlich blau?", created: ago(1) },
    { id: "a2", role: "assistant", text: "Sonnenlicht trifft auf winzige Luftteilchen und wird dabei gestreut – **blaues Licht** viel stärker als rotes. Deshalb erreicht uns aus allen Richtungen vor allem Blau.", tier: "standard", tier_label: "StrawMind", units: 8, created: ago(1) },
  ],
  c1: [
    { id: "p1", role: "user", text: "Erklär mir in einfachen Worten, wie Photosynthese funktioniert – mit einem Beispiel aus dem Alltag.", created: ago(14) },
    { id: "p2", role: "assistant", tier: "pro", tier_label: "StrawMind Pro", units: 20, created: ago(14), text: "## Kurz gesagt\nPflanzen bauen sich ihr Essen **selbst** – mit Licht als Energiequelle.\n\n1. Die Blätter nehmen **Kohlendioxid** aus der Luft auf.\n2. Die Wurzeln holen **Wasser** aus dem Boden.\n3. Das **Chlorophyll** fängt Sonnenlicht ein und macht daraus Zucker.\n4. Übrig bleibt **Sauerstoff** – den atmen wir ein.\n\n| Hinein | Heraus |\n|---|---|\n| Licht, Wasser, CO₂ | Zucker, Sauerstoff |\n\n> Alltagsbeispiel: Eine Zimmerpflanze am Fenster wächst zum Licht hin – dort kann sie am meisten Zucker bilden." },
    { id: "p3", role: "user", text: "Mach daraus 3 Quizfragen für meine Präsentation morgen.", created: ago(12) },
    { id: "p4", role: "assistant", tier: "standard", tier_label: "StrawMind", units: 8, created: ago(12), text: "Hier sind drei Fragen – von leicht bis knifflig:\n\n1. **Woher bekommt die Pflanze ihre Energie?**\n   Antwort: aus dem Sonnenlicht.\n2. **Welches Gas gibt die Pflanze dabei ab?**\n   Antwort: Sauerstoff.\n3. **Warum sind Blätter grün?**\n   Antwort: Das Chlorophyll schluckt rotes und blaues Licht und wirft grünes zurück.\n\nTipp: Stell Frage 3 zuletzt – sie sorgt meistens für einen Aha-Moment." },
  ],
  c2: [
    { id: "m1", role: "user", text: "Ich lege 1.000 € zu 5 % Zinsen an. Wie viel habe ich nach 10 Jahren?", created: ago(4), mode: "math" },
    {
      id: "m2", role: "assistant", tier: "standard", tier_label: "StrawMind", units: 8, created: ago(4),
      text: "Mit Zinseszins wächst dein Geld jedes Jahr um 5 % des **aktuellen** Betrags.\n\n1. Formel: `K = 1000 · 1,05^10`\n2. `1,05^10 = 1,628894…`\n3. `1000 · 1,628894 = 1.628,89`\n\n| Jahr | Kapital |\n|---|---|\n| 0 | 1.000,00 € |\n| 5 | 1.276,28 € |\n| 10 | 1.628,89 € |\n\n**Ergebnis:** Nach 10 Jahren hast du **1.628,89 €** – also 628,89 € Zinsen.",
      tools: [{ label: "Rechnet", ok: true }, { label: "Zeichnet ein Diagramm", ok: true }],
      cards: [{ type: "chart", chart: "line", title: "Kapital in €", labels: ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10"], series: [{ name: "Kapital", values: [1000, 1050, 1102.5, 1157.63, 1215.51, 1276.28, 1340.1, 1407.1, 1477.46, 1551.33, 1628.89] }], unit: "€" }],
    },
    { id: "m3", role: "user", text: "Mach mir dazu eine Übersicht als Word-Datei und stell einen Timer auf 25 Minuten zum Lernen.", created: ago(2) },
    {
      id: "m4", role: "assistant", tier: "pro", tier_label: "StrawMind Pro", units: 20, created: ago(1), text: "Fertig – die Übersicht liegt in deiner StrawCloud, und der Lern-Timer läuft.",
      tools: [{ label: "Erstellt eine Datei", ok: true }, { label: "Stellt einen Timer", ok: true }],
      cards: [{ type: "file", name: "Zinseszins-Übersicht.docx", size: 18432 }, { type: "timer", kind: "timer", seconds: 1500, label: "Lernen" }],
    },
  ],
  c3: [
    { id: "w1", role: "user", text: "Bau mir ein Widget für den Home-Bildschirm: Countdown bis zu den Sommerferien, schön sonnig gelb.", created: ago(3) },
    { id: "w2", role: "assistant", tier: "standard", tier_label: "StrawMind", units: 18, created: ago(2), text: "Fertig – dein Countdown zählt jeden Tag live herunter. Leg es über **Eigenes Widget** auf deinen Home-Bildschirm.", tools: [{ label: "Baut ein Widget", ok: true }], cards: [{ type: "widget", widget_id: "demo-3", name: "Sommerferien", family: "small", spec: JSON.stringify(HOLIDAY) }] },
  ],
};

const TASKS = [
  {
    id: "t1", title: "Marktanalyse KI-Lern-Apps", goal: "Recherchiere die 10 wichtigsten KI-Lern-Apps im deutschsprachigen Raum, vergleiche Preise, Funktionen und Bewertungen und schreibe einen Bericht mit Empfehlung für StrawMind.", kind: "research", status: "running", step_count: 23, max_steps: 400, units_used: 186, started_at: ago(38), updated_date: ago(1),
    todos: [{ id: 1, text: "Apps und Quellen sammeln", status: "done" }, { id: 2, text: "Preise und Funktionen vergleichen", status: "done" }, { id: 3, text: "Bewertungen auswerten", status: "in_progress" }, { id: 4, text: "Bericht schreiben", status: "pending" }, { id: 5, text: "Prüfen und als DOCX exportieren", status: "pending" }],
  },
  {
    id: "t2", title: "Präsentation Photosynthese", goal: "Erstelle eine Präsentation über Photosynthese für die 8. Klasse, 10 Folien, mit Diagrammen.", kind: "presentation", status: "waiting", step_count: 9, max_steps: 400, units_used: 64, started_at: ago(70), updated_date: ago(20),
    todos: [{ id: 1, text: "Thema recherchieren", status: "done" }, { id: 2, text: "Folien planen", status: "in_progress" }, { id: 3, text: "Folien gestalten", status: "pending" }],
    pending_question: { question: "Soll die Präsentation eher verspielt (Klasse 8) oder sachlich wirken?", options: ["Verspielt mit Farben", "Sachlich und klar"] },
  },
  {
    id: "t3", title: "Vokabel-Trainer als Web-App", goal: "Baue eine Web-App zum Lernen der Latein-Vokabeln aus Lektion 12 mit Karteikarten und Quiz.", kind: "app", status: "done", step_count: 41, max_steps: 400, units_used: 312, started_at: ago(60 * 28), finished_at: ago(60 * 27), updated_date: ago(60 * 27),
    todos: [{ id: 1, text: "Funktionen planen", status: "done" }, { id: 2, text: "App bauen", status: "done" }, { id: 3, text: "Testen und verbessern", status: "done" }],
    result: "Die App „Vokabel-Trainer“ ist fertig: 48 Karteikarten, Quiz-Modus mit Wiederholung falscher Wörter und Fortschrittsanzeige.",
    deliverables: [{ name: "Vokabel-Trainer (App)", mime: "text/html", size: 48211 }],
  },
];

const EVENTS = [
  { id: "e1", seq: 1, kind: "status", title: "Aufgabe angelegt", created_date: ago(38) },
  { id: "e2", seq: 2, kind: "thought", title: "Ich verschaffe mir zuerst einen Überblick.", detail: "Ich verschaffe mir zuerst einen Überblick über den Markt und lege dann einen Plan an.", created_date: ago(37) },
  { id: "e4", seq: 4, kind: "tool", title: "Recherchiert im Web", detail: "beliebteste KI Lern-Apps Deutschland 2026", tool: "web_search", created_date: ago(35) },
  { id: "e5", seq: 5, kind: "result", title: "Recherchiert im Web – erledigt", detail: "12 Apps gefunden, darunter Duolingo Max, Simpleclub, Studysmarter …", created_date: ago(34) },
  { id: "e6", seq: 8, kind: "tool", title: "Gibt eine Teilaufgabe ab", detail: "Preise aller 12 Apps mit Quellen", tool: "delegate", created_date: ago(20) },
  { id: "e6b", seq: 9, kind: "result", title: "Gibt eine Teilaufgabe ab – erledigt", detail: "Tabelle mit 12 Preisen und Quellen.", created_date: ago(12) },
  { id: "e7", seq: 10, kind: "tool", title: "Schreibt eine Datei", detail: "vergleich.html", tool: "file_write", created_date: ago(9) },
  { id: "e3", seq: 12, kind: "plan", title: "Plan aktualisiert", detail: "✓ Apps und Quellen sammeln\n✓ Preise und Funktionen vergleichen\n▸ Bewertungen auswerten\n○ Bericht schreiben", created_date: ago(8) },
  { id: "e8", seq: 13, kind: "thought", title: "Jetzt werte ich die Bewertungen aus.", detail: "Preise und Funktionen stehen in **vergleich.html**. Jetzt werte ich die App-Store-Bewertungen aus.", created_date: ago(2) },
  { id: "e9", seq: 14, kind: "tool", title: "Recherchiert im Web", detail: "Studysmarter App Store Bewertungen", tool: "web_search", created_date: ago(1) },
];

const AGENT_MODELS = [
  ["gpt_6_luna", "GPT-6 Luna", "OpenAI", 5], ["gemini_3_8_flash", "Gemini 3.8 Flash", "Google", 6], ["glm_5_2", "GLM 5.2", "Zhipu", 10],
  ["gpt_6_sol", "GPT-6 Sol", "OpenAI", 25], ["claude-sonnet-5", "Claude Sonnet 5", "Anthropic", 55], ["claude_opus_5_5", "Claude Opus 5.5", "Anthropic", 90],
].map(([id, label, group, units]) => ({ id, label, group, units, allowed: true }));

const NOTES = [
  { id: "n1", title: "Einkauf", body: "Milch, Erdbeeren, Brot", tags: ["Alltag"], pinned: true, color: "yellow", updated_date: ago(30) },
  { id: "n2", title: "Ideen für das Addon", body: "Spectral Mobs im End, neue Musikdisc", tags: ["Minecraft"], pinned: false, color: "pink", updated_date: ago(60 * 30) },
  { id: "n3", title: "Referat", body: "Photosynthese: Einstieg mit Zimmerpflanze, 3 Quizfragen am Ende", tags: ["Schule"], pinned: false, color: "yellow", updated_date: ago(60 * 50) },
];

const EVENTS_CAL = [
  { id: "d1", title: "Latein Lektion 12", date: new Date().toISOString().slice(0, 10), time: "16:00" },
  { id: "d2", title: "Referat Photosynthese", date: new Date(Date.now() + 86400000).toISOString().slice(0, 10), time: "08:15" },
  { id: "d3", title: "Mathe-Prüfung", date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), time: "" },
];

const CLOUD = [
  { id: "f1", name: "Zinseszins-Übersicht.docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 18432, folder: "", created_date: ago(2) },
  { id: "f2", name: "vergleich.html", mime: "text/html", size: 2210, folder: "Agent", created_date: ago(9) },
  { id: "f3", name: "Referat-Notizen.pdf", mime: "application/pdf", size: 412000, folder: "Schule", created_date: ago(60 * 30) },
];

const MEDIA = [
  { id: "md1", kind: "presentation", title: "Photosynthese", created_date: ago(90) },
  { id: "md2", kind: "audio", title: "Lernpodcast Latein", created_date: ago(300) },
  { id: "md3", kind: "app", title: "Vokabel-Trainer", created_date: ago(60 * 27) },
  { id: "md4", kind: "music", title: "Sommer-Jingle", created_date: ago(60 * 40) },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (x) => JSON.parse(JSON.stringify(x));

export function demoApi() {
  const state = { chats: clone(CHATS), conv: clone(CONVERSATIONS), widgets: clone(WIDGETS), notes: clone(NOTES), tasks: clone(TASKS) };
  let n = 100;
  return {
    demo: true,
    async call(action, body = {}) {
      await sleep(60);
      switch (action) {
        case "me": return clone(ME);
        case "chats/list": return { items: state.chats };
        case "chats/get": return { chat: { ...(state.chats.find((c) => c.id === body.id) || { id: body.id, title: "Chat" }), messages: state.conv[body.id] || [] } };
        case "chats/update": {
          const c = state.chats.find((x) => x.id === body.id);
          if (c) Object.assign(c, body);
          return { chat: c };
        }
        case "chats/delete": state.chats = state.chats.filter((c) => c.id !== body.id); return { ok: true };
        case "projects/list": return { items: PROJECTS };
        case "agent/list": return { items: state.tasks };
        case "agent/get": return { task: state.tasks.find((t) => t.id === body.id), events: body.id === "t1" ? EVENTS : EVENTS.slice(0, 3), files: [{ id: "f2", path: "vergleich.html", size: 2210, version: 2 }, { id: "f1", path: "quellen.md", size: 4821, version: 3 }] };
        case "agent/models": return { models: AGENT_MODELS, default: "gpt_6_luna", units: { day: ME.usage.units_day, week: ME.usage.units_week } };
        case "agent/create": {
          const t = { id: `t${++n}`, title: (body.goal || "Neue Aufgabe").slice(0, 40), goal: body.goal, status: "queued", step_count: 0, todos: [], updated_date: new Date().toISOString() };
          state.tasks.unshift(t);
          return { task: t };
        }
        case "widgets/list": return { items: state.widgets.map((w) => ({ ...w, spec: JSON.stringify(w.spec) })), limit: 20 };
        case "widgets/create_ai": {
          const w = { id: `demo-${++n}`, name: "Neues Widget", family: body.family || "small", spec: { ...HOLIDAY, name: "Neues Widget", family: body.family || "small" }, updated_date: new Date().toISOString() };
          state.widgets.unshift(w);
          await sleep(900);
          return { widget: { ...w, spec: JSON.stringify(w.spec) }, units: 10 };
        }
        case "widgets/delete": state.widgets = state.widgets.filter((w) => w.id !== body.id); return { ok: true };
        case "notes/list": return { items: state.notes };
        case "notes/save": {
          if (body.id) { const x = state.notes.find((m) => m.id === body.id); Object.assign(x, body, { updated_date: new Date().toISOString() }); return { note: x }; }
          const x = { ...body, id: `n${++n}`, updated_date: new Date().toISOString() };
          state.notes.unshift(x);
          return { note: x };
        }
        case "notes/delete": state.notes = state.notes.filter((m) => m.id !== body.id); return { ok: true };
        case "events/list": return { items: EVENTS_CAL };
        case "cloud/list": return { items: CLOUD, used_bytes: 432642, limit_mb: 5120 };
        case "media/list": return { items: MEDIA };
        case "apps/list": return { items: [{ id: "ua1", title: "Vokabel-Trainer", slug: "vokabeln", updated_date: ago(60 * 27) }] };
        case "presentations/list": return { items: [{ id: "pr1", title: "Photosynthese", slide_count: 10, updated_date: ago(90) }] };
        case "memory/list": return { items: [{ id: "mm1", text: "Lernt Latein, Lektion 12" }, { id: "mm2", text: "Mag kurze Antworten mit Beispielen" }] };
        case "units/costs": return ME.units;
        case "code/redeem": throw Object.assign(new Error("In der Demo können keine Codes eingelöst werden."), { status: 400 });
        default: return { ok: true };
      }
    },
    async *stream(action, body = {}) {
      if (action !== "chat/send") return;
      const id = body.chat_id || `demo-${++n}`;
      yield { event: "start", data: { chat_id: id, user_message_id: `u${n}` } };
      await sleep(500);
      const sky = /himmel|blau/i.test(body.text || "");
      const text = sky
        ? (body.style === "voice"
          ? "Weil die Luft das blaue Licht der Sonne viel stärker streut als das rote. Deshalb kommt Blau aus allen Richtungen zu uns."
          : "Sonnenlicht trifft auf winzige Luftteilchen und wird dabei gestreut – **blaues Licht** viel stärker als rotes. Deshalb erreicht uns aus allen Richtungen vor allem Blau.")
        : "Das ist die Demo-Ansicht. Melde dich an, um echte Antworten von StrawMind zu bekommen – mit deinem Konto und deinen Chats aus der App.";
      const words = text.split(/(\s+)/);
      for (const w of words) {
        yield { event: "delta", data: { text: w } };
        await sleep(28);
      }
      const tier = TIERS.find((t) => t.id === body.tier) || TIERS[2];
      yield { event: "done", data: { message: { id: `a${n}`, role: "assistant", text, tier: tier.id, tier_label: tier.label, units: tier.cost, created: new Date().toISOString() }, chat: { id, title: (body.text || "Neuer Chat").slice(0, 40) } } };
    },
    async upload(file) {
      await sleep(300);
      return { name: file.name, kind: file.type?.startsWith("image/") ? "image" : "file", url: URL.createObjectURL(file), file_uri: null };
    },
  };
}
