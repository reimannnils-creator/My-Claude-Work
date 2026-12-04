// Musik-Erzeugung über das Base44-KI-Gateway: POST {baseURL}/audio/music (Modell „automatic“ = Google Lyria 3.5).
// Liefert echte Songs als MP3 (mit Gesang oder instrumental, 15–180 Sekunden). Der Aufruf ist synchron und kann
// eine Minute oder länger dauern. Einheiten werden erst nach Erfolg gebucht (fehlgeschlagene Songs kosten nichts).
import { ApiError, clip, str } from "@/lib/server/util.server";
import { checkLimit, record, requireFeature, unitCost, resolveTier } from "@/lib/server/plans.server";
import { quick } from "@/lib/server/llm.server";

export const MUSIC_STYLES = [
  "Pop", "Lo-Fi", "Rock", "Elektro", "Hip-Hop", "Synthwave", "Ambient", "Klassik", "Filmmusik", "Jazz", "Kinderlied", "Akustik",
];
export const MUSIC_MOODS = ["fröhlich", "ruhig", "traurig", "episch", "verträumt", "energiegeladen"];

const clampInt = (v, lo, hi, d) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d;
};

/// Höchste Songlänge je Plan (Plus 60 s, Pro und Business 180 s; Admin/VIP 180 s).
export function maxMusicSeconds(ctx) {
  if (ctx.unlimited) return 180;
  return clampInt(ctx.limits.music_seconds ?? (ctx.planKey === "plus" ? 60 : 180), 15, 180, 60);
}

/// Baut den Lyria-Prompt: Stil, Stimmung, Beschreibung und – für Gesang – Songtext mit [Verse]/[Chorus].
export function buildMusicPrompt({ prompt = "", style = "", mood = "", lyrics = "", instrumental = false, language = "Deutsch" }) {
  const parts = [];
  if (style) parts.push(`Style: ${str(style, 200)}.`);
  if (mood) parts.push(`Mood: ${str(mood, 80)}.`);
  if (prompt) parts.push(str(prompt, 1200));
  if (instrumental) parts.push("Instrumental only, no vocals.");
  else if (lyrics) parts.push(`Vocals in ${language}. Lyrics:\n${str(lyrics, 2400)}`);
  else parts.push(`Vocals in ${language}.`);
  return parts.join("\n").slice(0, 4000);
}

/// Schreibt einen kurzen Songtext mit [Verse]/[Chorus], wenn der Nutzer keinen mitgibt (schnelles Modell).
async function writeLyrics(ctx, idea, style, mood) {
  const model = resolveTier(ctx, "mini")?.model;
  const text = await quick(
    ctx.base44,
    model,
    "Du schreibst Songtexte auf Deutsch. Gib NUR den Songtext aus, gegliedert mit [Verse], [Chorus], [Verse], [Chorus] (optional [Bridge]). Kurze, singbare Zeilen mit Reimen, höchstens 16 Zeilen. Kinderfreundlich, keine Markennamen, keine echten Personen.",
    `Thema/Idee: ${idea || "ein schöner Tag"}\nStil: ${style || "Pop"}\nStimmung: ${mood || "fröhlich"}`,
    500,
  );
  return text.replace(/```/g, "").trim();
}

function gatewayError(status, body) {
  const msg = body?.error?.message || "";
  if (status === 400) return new ApiError(400, `Die Beschreibung wurde abgelehnt oder ist ungültig${msg ? `: ${clip(msg, 160)}` : ""}.`, "music_input");
  if (status === 402) return new ApiError(503, "Die Musik-Erzeugung ist gerade nicht verfügbar (Guthaben der App aufgebraucht).", "music_credits");
  if (status === 429) return new ApiError(503, "Gerade werden zu viele Songs erzeugt. Bitte versuche es in einer Minute noch einmal.", "music_busy");
  return new ApiError(502, "Der Musikdienst hat nicht geantwortet. Bitte versuche es noch einmal.", "music_failed");
}

/// Prüft die Eingaben, Plan und Einheiten. Liefert die fertigen Parameter für den Gateway-Aufruf.
async function prepare(ctx, input) {
  requireFeature(ctx, "music", "Musik");
  if (ctx.user.kids_mode) throw new ApiError(403, "Musik ist im Kindermodus ausgeschaltet.", "kids");
  if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
  const instrumental = input.instrumental === true || input.instrumental === "true";
  const style = str(input.style, 200).trim();
  const mood = str(input.mood, 80).trim();
  const idea = str(input.prompt, 1200).trim();
  if (!idea && !style && !str(input.lyrics, 10).trim()) throw new ApiError(400, "Beschreibe den Song (Stil, Stimmung oder Thema).", "empty");
  const maxSec = maxMusicSeconds(ctx);
  const duration = clampInt(input.duration, 15, maxSec, Math.min(60, maxSec));
  const units = unitCost(ctx, "music");
  const decision = await checkLimit(ctx, "music", units);
  const title = str(input.title, 80).trim() || clip(idea || `${style || "Song"} ${mood}`.trim(), 60);
  return { instrumental, style, mood, idea, duration, units, decision, title, lyrics: str(input.lyrics, 2400).trim() };
}

/// Ruft Lyria auf (synchron, bis knapp 3 Minuten). Schreibt vorher bei Bedarf den Songtext.
async function callGateway(ctx, p) {
  if (!p.instrumental && !p.lyrics) p.lyrics = await writeLyrics(ctx, p.idea, p.style, p.mood);
  const prompt = buildMusicPrompt({ prompt: p.idea, style: p.style, mood: p.mood, lyrics: p.lyrics, instrumental: p.instrumental });
  const { baseURL, token, headers } = ctx.base44.asServiceRole.aiGateway.connection();
  let res;
  try {
    res = await fetch(`${baseURL.replace(/\/$/, "")}/audio/music`, {
      method: "POST",
      headers: { ...(headers || {}), Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ model: "automatic", prompt, duration_seconds: p.duration, instrumental: p.instrumental, response_format: "mp3" }),
      signal: AbortSignal.timeout(175000),
    });
  } catch {
    throw new ApiError(502, "Der Musikdienst hat zu lange gebraucht oder ist nicht erreichbar. Bitte versuche es noch einmal.", "music_failed");
  }
  let body = null;
  try { body = await res.json(); } catch { /* leer */ }
  if (!res.ok || !body?.url) throw gatewayError(res.status, body);
  return { url: body.url, model: body.model || "lyria_3_5", seconds: Number(body.duration_seconds) || p.duration, prompt };
}

const metaOf = (p, extra = {}) => ({ style: p.style, mood: p.mood, lyrics: p.lyrics, instrumental: p.instrumental, duration: p.duration, idea: clip(p.idea, 300), ...extra });

/// Erzeugt einen Song synchron (Chat und Agent), speichert ihn als Medium (Art „music“) und bucht die Einheiten.
export async function generateMusic(ctx, input, { chatId = "", taskId = "" } = {}) {
  const p = await prepare(ctx, input);
  const g = await callGateway(ctx, p);
  await record(ctx, "music", p.units, { ref: clip(p.title, 60) }, p.decision);
  const media = await ctx.sr.entities.Media.create({
    kind: "music", owner_id: ctx.user.id, chat_id: chatId, task_id: taskId,
    title: p.title, prompt: clip(g.prompt, 600), url: g.url, mime: "audio/mpeg",
    meta: metaOf(p, { status: "done", duration: g.seconds, model: g.model, source: taskId ? "agent" : "chat" }),
  }).catch(() => null);
  return { url: g.url, title: p.title, style: p.style, mood: p.mood, lyrics: p.lyrics, instrumental: p.instrumental, duration: g.seconds, units: p.units, media_id: media?.id || null };
}

/// Startet einen Song im Hintergrund (App StrawSound): legt sofort ein Medium mit Status „pending“ an,
/// die App fragt mit music/status nach. Einheiten werden erst nach Erfolg gebucht.
export async function startMusic(ctx, input, runInBackground) {
  const p = await prepare(ctx, input);
  const media = await ctx.sr.entities.Media.create({
    kind: "music", owner_id: ctx.user.id, title: p.title, prompt: clip(p.idea, 600), url: "", mime: "audio/mpeg",
    meta: metaOf(p, { status: "pending", started_at: new Date().toISOString(), source: "strawsound" }),
  });
  const work = (async () => {
    try {
      const g = await callGateway(ctx, p);
      await record(ctx, "music", p.units, { ref: clip(p.title, 60) }, p.decision);
      await ctx.sr.entities.Media.update(media.id, { url: g.url, prompt: clip(g.prompt, 600), meta: metaOf(p, { status: "done", duration: g.seconds, model: g.model, source: "strawsound" }) });
    } catch (e) {
      await ctx.sr.entities.Media.update(media.id, { meta: metaOf(p, { status: "failed", error: clip(e.message || "Fehler", 200), source: "strawsound" }) }).catch(() => {});
    }
  })();
  runInBackground(work);
  return { media: { ...media, meta: metaOf(p, { status: "pending", source: "strawsound" }) }, units: p.units };
}
