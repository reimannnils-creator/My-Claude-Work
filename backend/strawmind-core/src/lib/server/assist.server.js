// KI-Helfer für die Straw-Apps (Notizen, Docs, Sheets, Termine, Umfragen, Wetter):
// eine kurze Aufgabe mit dem schnellen Modell (StrawMind Mini). Kostet „assist“-Einheiten.
import { ApiError, clip, str } from "@/lib/server/util.server";
import { checkLimit, record, resolveTier, unitCost } from "@/lib/server/plans.server";
import { complete } from "@/lib/server/llm.server";

const BASE = "Du bist der KI-Helfer in einer App von StrawMind. Antworte auf Deutsch, knapp und direkt, ohne Einleitung und ohne Schlusssatz.";

/// Aufgaben je App: Systemanweisung und Ausgabeform („text“ oder „json“).
const TASKS = {
  notes: {
    summarize: ["Fasse die Notiz in 2–4 kurzen Stichpunkten zusammen (Markdown-Liste).", "text"],
    todo: ["Mach aus der Notiz eine Aufgabenliste im Format „- [ ] Aufgabe“, eine Aufgabe pro Zeile.", "text"],
    improve: ["Verbessere Rechtschreibung, Grammatik und Klarheit. Inhalt und Ton bleiben gleich. Gib nur den verbesserten Text aus.", "text"],
    continue: ["Schreibe die Notiz sinnvoll weiter (2–5 Sätze oder Punkte im gleichen Stil). Gib nur die Fortsetzung aus.", "text"],
    title: ["Gib einen kurzen, treffenden Titel (höchstens 5 Wörter) ohne Anführungszeichen aus.", "text"],
  },
  docs: {
    improve: ["Überarbeite den Text: bessere Formulierungen, korrekte Rechtschreibung, klare Struktur. Behalte Markdown bei. Gib nur den Text aus.", "text"],
    shorten: ["Kürze den Text auf etwa die Hälfte, ohne Kernaussagen zu verlieren. Gib nur den Text aus.", "text"],
    expand: ["Erweitere den Text um Details, Beispiele und Übergänge (etwa doppelte Länge). Gib nur den Text aus.", "text"],
    formal: ["Schreibe den Text in einen sachlichen, förmlichen Ton um. Gib nur den Text aus.", "text"],
    casual: ["Schreibe den Text in einen lockeren, freundlichen Ton um. Gib nur den Text aus.", "text"],
    translate_en: ["Übersetze den Text ins Englische. Behalte Markdown bei. Gib nur die Übersetzung aus.", "text"],
    write: ["Schreibe einen Text nach der Anweisung des Nutzers, gegliedert mit Markdown-Überschriften. Gib nur den Text aus.", "text"],
  },
  sheets: {
    table: ["Erstelle eine Tabelle nach der Beschreibung. Antworte NUR mit JSON: {\"rows\": [[\"Kopf1\",\"Kopf2\"],[\"Wert\",\"Wert\"]]}. Erste Zeile = Spaltenköpfe, höchstens 8 Spalten und 30 Zeilen. Zahlen als Zahlen-Text ohne Einheit, Formeln mit =, z. B. \"=SUMME(B2:B5)\" (Funktionen SUMME, MITTELWERT, MIN, MAX, ANZAHL).", "json"],
    formula: ["Gib eine Formel für die Tabelle nach der Beschreibung. Antworte NUR mit JSON: {\"formula\": \"=…\", \"explanation\": \"ein Satz\"}. Erlaubt: + - * / Klammern, Zellbezüge wie A1, Bereiche wie B2:B9, SUMME, MITTELWERT, MIN, MAX, ANZAHL.", "json"],
  },
  date: {
    parse: ["Lies aus dem Text einen Termin. Antworte NUR mit JSON: {\"title\": \"…\", \"date\": \"JJJJ-MM-TT\", \"time\": \"HH:MM\" oder \"\", \"note\": \"…\" oder \"\"}. Relative Angaben (morgen, nächsten Freitag) beziehst du auf das heutige Datum.", "json"],
  },
  surveys: {
    questions: ["Erstelle Umfragefragen zum Thema. Antworte NUR mit JSON: {\"title\": \"…\", \"questions\": [{\"text\": \"…\", \"type\": \"single\"|\"multi\"|\"text\", \"options\": [\"…\"]}]}. 4–8 Fragen, bei single/multi 2–6 Antwortmöglichkeiten, bei text keine.", "json"],
  },
  sun: {
    advice: ["Gib anhand der Wetterdaten einen kurzen, praktischen Tipp für heute (2–3 Sätze): was anziehen, ob Schirm oder Sonnencreme, gute Zeit für draußen.", "text"],
  },
  music: {
    lyrics: ["Schreibe einen deutschen Songtext zum Thema, gegliedert mit [Verse], [Chorus], [Verse], [Chorus]. Kurze, singbare, gereimte Zeilen, höchstens 16 Zeilen. Gib nur den Songtext aus.", "text"],
  },
};

export const ASSIST_TASKS = Object.fromEntries(Object.entries(TASKS).map(([app, t]) => [app, Object.keys(t)]));

function parseJson(raw) {
  const m = String(raw || "").match(/\{[\s\S]*\}/);
  if (!m) return null;
  try { return JSON.parse(m[0]); } catch { return null; }
}

export async function runAssist(ctx, b) {
  const app = str(b.app, 20);
  const task = str(b.task, 20);
  const def = TASKS[app]?.[task];
  if (!def) throw new ApiError(400, "Unbekannte KI-Aufgabe.", "assist_task");
  if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
  const text = str(b.text, 12000).trim();
  if (!text) throw new ApiError(400, "Es gibt noch keinen Text für den KI-Helfer.", "empty");
  const [instruction, format] = def;
  const units = unitCost(ctx, "assist");
  const decision = await checkLimit(ctx, "assist", units);
  const now = new Date();
  const tz = str(b.timezone, 60) || "Europe/Berlin";
  const today = now.toLocaleDateString("de-DE", { timeZone: tz, weekday: "long", year: "numeric", month: "2-digit", day: "2-digit" });
  const iso = now.toLocaleDateString("sv-SE", { timeZone: tz });
  const system = `${BASE}\nHeute ist ${today} (${iso}), Zeitzone ${tz}.${ctx.user.kids_mode ? "\nDer Nutzer ist ein Kind: einfache Sprache, kinderfreundliche Inhalte." : ""}\n\nAufgabe: ${instruction}`;
  const model = resolveTier(ctx, "mini").model;
  const { message } = await complete(ctx.base44, {
    model,
    messages: [{ role: "system", content: system }, { role: "user", content: text }],
    maxTokens: format === "json" ? 1800 : 1400,
    temperature: format === "json" ? 0.2 : 0.5,
  });
  const out = String(message?.content || "").trim();
  if (!out) throw new ApiError(502, "Der KI-Helfer hat nichts geliefert. Bitte noch einmal versuchen.", "assist_empty");
  await record(ctx, "assist", units, { ref: `${app}/${task}` }, decision);
  if (format === "json") {
    const data = parseJson(out);
    if (!data) throw new ApiError(502, "Der KI-Helfer hat kein lesbares Ergebnis geliefert. Bitte noch einmal versuchen.", "assist_json");
    return { data, units };
  }
  return { text: out.replace(/^```[a-z]*\n?|```$/g, "").trim(), units, preview: clip(out, 120) };
}
