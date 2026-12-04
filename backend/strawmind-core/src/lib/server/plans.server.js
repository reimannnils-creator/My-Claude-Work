// Pläne, Limits, Konto und Verbrauch. Einzige Stelle, an der Limits geprüft werden.
import { ApiError, dayKey, monthKey, nowIso, safeJson, firstWhere, pageItems } from "@/lib/server/util.server";

// ---------------------------------------------------------------------------
// Einheiten: Jede Aktion kostet Einheiten, ungefähr im Verhältnis ihrer API-Kosten.
// 1 Einheit ≈ 0,1 Cent API-Kosten (Schätzung nach Listenpreisen, im Admin-Bereich anpassbar).
// Es gibt ein Tageslimit und ein Wochenlimit; das Wochenlimit ist 4 Tageslimits.
// Eine Aktion startet, solange das Tageslimit noch nicht erreicht ist UND das Wochenlimit sie noch deckt.
// Rechnung (Preise Plus 3,49 €, Pro 6,99 €, Business 19,99 €; abzüglich 19 % MwSt. und 15 % Apple):
//   höchstens 4,33 Wochen × 4 Tageslimits = 17,3 Tageslimits pro Monat
//   → selbst wer jede Woche alles ausschöpft, kostet höchstens ~60 % des Netto-Preises; im Schnitt deutlich weniger.
// ---------------------------------------------------------------------------
export const UNIT = { label: "Einheiten", short: "E", cent: 0.1, week_factor: 4 };

export const DEFAULT_PLANS = {
  free: {
    label: "Free", units_day: 30, video: false, speech: false, music: false, music_seconds: 0,
    apps: 0, widgets: 1, agent_active: 1, agent_max_steps: 60, cloud_mb: 50, file_mb: 5,
    pro_model: false, ultra_model: false, surveys: false,
  },
  plus: {
    label: "Plus", units_day: 85, video: true, speech: true, music: true, music_seconds: 60,
    apps: 5, widgets: 5, agent_active: 3, agent_max_steps: 300, cloud_mb: 1024, file_mb: 25,
    pro_model: true, ultra_model: false, surveys: true,
  },
  pro: {
    label: "Pro", units_day: 170, video: true, speech: true, music: true, music_seconds: 180,
    apps: 30, widgets: 20, agent_active: 10, agent_max_steps: 1500, cloud_mb: 5120, file_mb: 100,
    pro_model: true, ultra_model: true, surveys: true,
  },
  business: {
    label: "Business", units_day: 490, video: true, speech: true, music: true, music_seconds: 180,
    apps: 30, widgets: 100, agent_active: 25, agent_max_steps: 5000, cloud_mb: 20480, file_mb: 500,
    pro_model: true, ultra_model: true, surveys: true,
  },
};

/// Modellstufen von StrawMind (ohne Fable und Astra). Kosten = Einheiten pro Chat-Nachricht.
export const TIERS = [
  { id: "mini", label: "StrawMind Mini", model: "gemini_3_8_flash", cost: 2, needs: null, desc: "Blitzschnell und sparsam" },
  { id: "go", label: "StrawMind Go", model: "gpt_6_luna", cost: 3, needs: null, desc: "Für den Alltag" },
  { id: "standard", label: "StrawMind", model: "gpt_6_sol", cost: 8, needs: null, desc: "Klug und ausgewogen" },
  { id: "pro", label: "StrawMind Pro", model: "claude-sonnet-5", cost: 20, needs: "pro_model", desc: "Für schwierige Aufgaben" },
  { id: "ultra", label: "StrawMind Ultra", model: "claude_opus_5_5", cost: 35, needs: "ultra_model", desc: "Das stärkste Modell" },
];

/// Einheiten je Aktion (ohne Chat-Nachrichten, die kosten je Stufe).
export const DEFAULT_COSTS = {
  image: 40,            // Bild erzeugen
  video_second: 60,     // Video: je Sekunde (4 s = 240, 8 s = 480)
  research: 10,         // Websuche mit Zusammenfassung
  speech: 8,            // Text vorlesen
  music: 100,           // echter Song als MP3 (Google Lyria, je Song abgerechnet)
  assist: 2,            // KI-Helfer in den Apps (schnelles Modell)
  podcast: 15,          // Podcast-Skript und Stimmen
  app_edit: 20,         // Web-App ändern (lange Ausgabe)
  slide_edit: 12,       // Folie überarbeiten
  widget_html: 10,      // HTML für ein Widget erzeugen
  delegate_step: 6,     // Schritt eines Hilfsagenten (schnelles Modell)
};

/// Einheiten je Agenten-Schritt und Modell (langer Kontext, darum teurer als eine Chat-Nachricht).
export const AGENT_STEP_COSTS = {
  gemini_3_8_flash: 6, gpt_6_luna: 5, gpt_5_6_luna: 5, glm_5_2: 10, gpt_5_6_terra: 12, gpt_5_4: 12,
  gpt_6_sol: 25, gpt_6_2_sol: 25, gpt_5_6_sol: 25, gemini_3_1_pro: 25,
  "claude-sonnet-5": 55, claude_sonnet_4_6: 55,
  claude_opus_5_5: 90, claude_opus_5: 90, claude_opus_4_8: 90, claude_opus_4_7: 90, claude_opus_4_6: 90,
};

/// Bezeichnungen für die Aufschlüsselung im Verbrauch.
export const KIND_LABELS = {
  chat: "Chat", image: "Bilder", video: "Videos", research: "Recherchen", speech: "Vorlesen", music: "Musik", podcast: "Podcasts",
  agent: "Agent", app_edit: "Apps", slide_edit: "Präsentationen", widget_html: "Widgets", ask: "Kurzbefehle", tournament: "KI-Turniere", delegate: "Hilfsagenten", assist: "KI-Helfer",
};

// Modelle, die der Agent nutzen darf (alle Gateway-Modelle außer Astra und Fable).
// pro: true → ab dem Plus-Plan; jeder Schritt kostet Einheiten nach AGENT_STEP_COSTS.
export const AGENT_MODELS = [
  { id: "claude-sonnet-5", label: "Claude Sonnet 5", group: "Anthropic", pro: false },
  { id: "claude_sonnet_4_6", label: "Claude Sonnet 4.6", group: "Anthropic", pro: false },
  { id: "claude_opus_5_5", label: "Claude Opus 5.5", group: "Anthropic", pro: true },
  { id: "claude_opus_5", label: "Claude Opus 5", group: "Anthropic", pro: true },
  { id: "claude_opus_4_8", label: "Claude Opus 4.8", group: "Anthropic", pro: true },
  { id: "claude_opus_4_7", label: "Claude Opus 4.7", group: "Anthropic", pro: true },
  { id: "claude_opus_4_6", label: "Claude Opus 4.6", group: "Anthropic", pro: true },
  { id: "gpt_6_luna", label: "GPT-6 Luna", group: "OpenAI", pro: false },
  { id: "gpt_6_sol", label: "GPT-6 Sol", group: "OpenAI", pro: true },
  { id: "gpt_6_2_sol", label: "GPT-6.2 Sol", group: "OpenAI", pro: true },
  { id: "gpt_5_6_luna", label: "GPT-5.6 Luna", group: "OpenAI", pro: false },
  { id: "gpt_5_6_terra", label: "GPT-5.6 Terra", group: "OpenAI", pro: false },
  { id: "gpt_5_6_sol", label: "GPT-5.6 Sol", group: "OpenAI", pro: true },
  { id: "gpt_5_4", label: "GPT-5.4", group: "OpenAI", pro: false },
  { id: "gemini_3_8_flash", label: "Gemini 3.8 Flash", group: "Google", pro: false },
  { id: "gemini_3_1_pro", label: "Gemini 3.1 Pro", group: "Google", pro: true },
  { id: "glm_5_2", label: "GLM 5.2", group: "Zhipu", pro: false },
];

export function agentModel(id) {
  return AGENT_MODELS.find((m) => m.id === id) || null;
}

export function isProModel(id) {
  return !!agentModel(id)?.pro;
}

export const DEFAULT_MODELS = {
  chat: "gpt_6_sol",
  pro: "claude-sonnet-5",
  agent: "gpt_6_luna",
  fast: "gemini_3_8_flash",
  research: "gemini_3_8_flash",
  vision: "automatic",
  tournament: ["automatic", "claude-sonnet-5", "gemini_3_8_flash", "gpt_6_luna", "glm_5_2"],
};

export async function loadSettings(sr) {
  const map = {};
  try {
    const page = await sr.entities.AppSetting.filter({}, { limit: 200 });
    for (const s of pageItems(page)) if (s.key) map[s.key] = s.value;
  } catch { /* keine Einstellungen */ }
  return map;
}

export function plansFrom(settings) {
  const override = safeJson(settings?.plans, null);
  if (!override) return DEFAULT_PLANS;
  const out = {};
  for (const k of Object.keys(DEFAULT_PLANS)) out[k] = { ...DEFAULT_PLANS[k], ...(override[k] || {}) };
  return out;
}

export function modelsFrom(settings) {
  const m = { ...DEFAULT_MODELS };
  for (const k of ["chat", "pro", "agent", "fast", "research", "vision"]) if (settings?.[`model.${k}`]) m[k] = settings[`model.${k}`];
  const t = safeJson(settings?.["model.tournament"], null);
  if (Array.isArray(t) && t.length >= 2) m.tournament = t;
  return m;
}

export function costsFrom(settings) {
  const o = safeJson(settings?.["units.costs"], null) || {};
  return { ...DEFAULT_COSTS, ...(o.actions || {}), agent: { ...AGENT_STEP_COSTS, ...(o.agent || {}) }, tiers: o.tiers || {} };
}

export function tiersFrom(settings) {
  const o = safeJson(settings?.["units.costs"], null) || {};
  return TIERS.map((t) => ({ ...t, model: settings?.[`tier.${t.id}.model`] || t.model, cost: Number(o.tiers?.[t.id] ?? t.cost) }));
}

export async function getAccount(sr, user) {
  let acc = await firstWhere(sr.entities.Account, { user_id: user.id });
  if (!acc) {
    acc = await sr.entities.Account.create({ user_id: user.id, email: user.email, plan: "free", plan_source: "free" });
  }
  // Abgelaufene Pläne zurücksetzen.
  if (acc.plan !== "free" && acc.plan_expires_at && new Date(acc.plan_expires_at) < new Date()) {
    acc = await sr.entities.Account.update(acc.id, { plan: "free", plan_source: "free", plan_expires_at: null });
  }
  return acc;
}

// Baut den Anfrage-Kontext: Nutzer, Konto, Plan, Limits, Einstellungen.
export async function buildContext(base44, user) {
  const sr = base44.asServiceRole;
  const [account, settings] = await Promise.all([getAccount(sr, user), loadSettings(sr)]);
  if (account.banned) throw new ApiError(403, "Dieses Konto ist gesperrt.", "banned");
  const plans = plansFrom(settings);
  const isAdmin = user.role === "admin";
  const planKey = plans[account.plan] ? account.plan : "free";
  return {
    base44,
    sr,
    user,
    account,
    settings,
    plans,
    models: modelsFrom(settings),
    costs: costsFrom(settings),
    tiers: tiersFrom(settings),
    planKey,
    limits: plans[planKey],
    isAdmin,
    unlimited: isAdmin || account.vip === true,
  };
}

// ---------------------------------------------------------------------------
// Einheiten zählen
// ---------------------------------------------------------------------------

/// Montag der aktuellen Woche (UTC) als Schlüssel, z. B. „2026-11-30“.
export function weekKey(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const wd = (x.getUTCDay() + 6) % 7;
  x.setUTCDate(x.getUTCDate() - wd);
  return x.toISOString().slice(0, 10);
}

export function dayLimit(ctx) { return Number(ctx.limits.units_day ?? 0); }
export function weekLimit(ctx) { return Number(ctx.limits.units_week ?? dayLimit(ctx) * UNIT.week_factor); }

async function sumUnits(ctx, query) {
  const q = { user_id: ctx.user.id, v: 2, ...query };
  try {
    const res = await ctx.sr.entities.UsageLedger.aggregate({ query: q, groupBy: "kind", sum: ["amount"] });
    const by = {};
    for (const row of res?.rows || []) by[row.kind] = Number(row.sum_amount ?? 0);
    return by;
  } catch {
    const page = await ctx.sr.entities.UsageLedger.filter(q, { limit: 1000 });
    const by = {};
    for (const r of pageItems(page)) by[r.kind] = (by[r.kind] || 0) + (Number(r.amount) || 0);
    return by;
  }
}
const total = (by) => Object.values(by).reduce((a, b) => a + b, 0);

export async function unitsUsed(ctx) {
  const [day, week] = await Promise.all([sumUnits(ctx, { day: dayKey() }), sumUnits(ctx, { week: weekKey() })]);
  return { day: total(day), week: total(week), byKind: week };
}

/// Modellstufe auflösen (mit Plan-Prüfung). Unbekannt → Standard der Stufe des Plans.
export function resolveTier(ctx, id) {
  const tiers = ctx.tiers || TIERS;
  const fallback = defaultTier(ctx);
  const t = tiers.find((x) => x.id === id) || tiers.find((x) => x.id === fallback);
  if (t.needs && !ctx.unlimited && !ctx.limits[t.needs]) {
    const need = t.needs === "ultra_model" ? "Pro" : "Plus";
    throw new ApiError(403, `${t.label} gibt es ab dem ${need}-Plan.`, "plan", { feature: t.needs });
  }
  return t;
}

export function defaultTier(ctx) {
  return ctx.planKey === "free" && !ctx.unlimited ? "go" : "standard";
}

export function tierList(ctx) {
  return (ctx.tiers || TIERS).map((t) => ({ id: t.id, label: t.label, desc: t.desc, cost: t.cost, allowed: ctx.unlimited || !t.needs || !!ctx.limits[t.needs], needs: t.needs === "ultra_model" ? "pro" : t.needs ? "plus" : null }));
}

/// Einheiten einer Aktion: Schlüssel aus DEFAULT_COSTS, „chat:<stufe>“, „agent:<modell>“ oder „video:<sekunden>“.
export function unitCost(ctx, key) {
  const c = ctx.costs || costsFrom({});
  if (key.startsWith("chat:")) return Number((ctx.tiers || TIERS).find((t) => t.id === key.slice(5))?.cost ?? 8);
  if (key.startsWith("agent:")) return Number(c.agent[key.slice(6)] ?? 25);
  if (key.startsWith("video:")) return Number(c.video_second) * Math.max(1, Number(key.slice(6)) || 6);
  return Number(c[key] ?? 0);
}

/// Prüft, ob eine Aktion mit „units“ Einheiten starten darf. Wirft 429 mit deutscher Meldung.
/// Bild- und Video-Guthaben (gekaufte Pakete) werden vor den Einheiten verbraucht.
export async function checkLimit(ctx, kind, units = 0) {
  if (ctx.unlimited) return { source: "unlimited", units };
  if (kind === "image" && (ctx.account.image_credits || 0) > 0) return { source: "credits", credits: "image_credits", units: 0 };
  if (kind === "video" && (ctx.account.video_credits || 0) > 0) return { source: "credits", credits: "video_credits", units: 0 };
  const dl = dayLimit(ctx);
  const wl = weekLimit(ctx);
  const used = await unitsUsed(ctx);
  if (used.day >= dl) {
    throw new ApiError(429, `Tageslimit erreicht: ${dl} ${UNIT.label} im ${ctx.limits.label}-Plan. Morgen geht es weiter – oder wechsle den Plan.`, "limit", { scope: "day", limit: dl, used: used.day });
  }
  if (used.week + units > wl) {
    const left = Math.max(0, wl - used.week);
    throw new ApiError(429, `Wochenlimit erreicht: Diese Aktion braucht ${units} ${UNIT.label}, diese Woche sind noch ${left} von ${wl} übrig.`, "limit", { scope: "week", limit: wl, used: used.week, need: units });
  }
  return { source: "plan", units, day: used.day, week: used.week };
}

/// Verbrauch buchen (Einheiten in „amount“, Version 2).
export async function record(ctx, kind, units = 0, extra = {}, decision = null) {
  if (decision?.source === "credits" && decision.credits) {
    const left = Math.max(0, (ctx.account[decision.credits] || 0) - 1);
    ctx.account = await ctx.sr.entities.Account.update(ctx.account.id, { [decision.credits]: left });
    units = 0;
  }
  try {
    await ctx.sr.entities.UsageLedger.create({
      user_id: ctx.user.id, kind, amount: Number(units) || 0, v: 2, day: dayKey(), week: weekKey(), month: monthKey(), model: extra.model || "", ref: extra.ref || "",
    });
  } catch { /* Verbrauch darf die Antwort nicht verhindern */ }
}

export function requireFeature(ctx, flag, label) {
  if (ctx.unlimited) return;
  if (!ctx.limits[flag]) throw new ApiError(403, `${label} ist ab einem höheren Plan verfügbar.`, "plan", { feature: flag });
}

/// Verbrauch für „me“: Tag und Woche plus Aufschlüsselung der Woche nach Art.
export async function usageSummary(ctx) {
  const used = await unitsUsed(ctx);
  const out = {
    units_day: { used: used.day, limit: ctx.unlimited ? null : dayLimit(ctx), period: "day" },
    units_week: { used: used.week, limit: ctx.unlimited ? null : weekLimit(ctx), period: "week" },
  };
  for (const [kind, units] of Object.entries(used.byKind)) out[`kind_${kind}`] = { used: units, limit: null, period: "week" };
  return out;
}

/// Kostentabelle für „Was kostet was“.
export function costTable(ctx) {
  const c = ctx.costs || costsFrom({});
  const rows = [
    ...tierList(ctx).map((t) => ({ group: "Chat", label: `Nachricht · ${t.label}`, units: t.cost })),
    { group: "Erstellen", label: "Bild", units: c.image },
    { group: "Erstellen", label: "Video (4 / 6 / 8 Sekunden)", units: c.video_second * 4, note: `${c.video_second * 4} / ${c.video_second * 6} / ${c.video_second * 8}` },
    { group: "Erstellen", label: "Vorlesen", units: c.speech },
    { group: "Erstellen", label: "Song (MP3, bis 1 bzw. 3 Minuten)", units: c.music },
    { group: "Erstellen", label: "Podcast", units: c.podcast },
    { group: "Erstellen", label: "Widget-HTML per KI", units: c.widget_html },
    { group: "Werkzeuge", label: "Websuche", units: c.research },
    { group: "Werkzeuge", label: "KI-Helfer in den Apps", units: c.assist },
    { group: "Werkzeuge", label: "Web-App ändern", units: c.app_edit },
    { group: "Werkzeuge", label: "Folie überarbeiten", units: c.slide_edit },
    ...AGENT_MODELS.filter((m) => ["gemini_3_8_flash", "gpt_6_luna", "glm_5_2", "gpt_6_sol", "claude-sonnet-5", "claude_opus_5_5"].includes(m.id))
      .map((m) => ({ group: "Agent", label: `Schritt · ${m.label}`, units: Number(c.agent[m.id] ?? 25) })),
  ];
  return { unit: UNIT, day_limit: dayLimit(ctx), week_limit: weekLimit(ctx), rows };
}

export function publicAccount(ctx) {
  const a = ctx.account;
  return {
    plan: ctx.planKey,
    plan_label: ctx.limits.label,
    plan_source: a.plan_source,
    plan_expires_at: a.plan_expires_at || null,
    vip: !!a.vip,
    image_credits: a.image_credits || 0,
    video_credits: a.video_credits || 0,
    is_admin: ctx.isAdmin,
    unlimited: ctx.unlimited,
    limits: { ...ctx.limits, units_week: weekLimit(ctx) },
    since: a.created_date || nowIso(),
  };
}
