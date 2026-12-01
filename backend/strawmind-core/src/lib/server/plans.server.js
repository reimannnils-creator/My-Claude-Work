// Pläne, Limits, Konto und Verbrauch. Einzige Stelle, an der Limits geprüft werden.
import { ApiError, dayKey, monthKey, nowIso, safeJson, firstWhere, pageItems } from "@/lib/server/util.server";

export const DEFAULT_PLANS = {
  free: {
    label: "Free", messages_day: 30, images_day: 2, videos_month: 0, speech: false, music: false, research_day: 5,
    apps: 0, agent_active: 1, agent_steps_day: 60, agent_max_steps: 80, cloud_mb: 50, file_mb: 5,
    presentations_month: 2, pro_model: false, surveys: false,
  },
  plus: {
    label: "Plus", messages_day: 400, images_day: 20, videos_month: 0, speech: true, music: false, research_day: 50,
    apps: 5, agent_active: 3, agent_steps_day: 600, agent_max_steps: 400, cloud_mb: 1024, file_mb: 25,
    presentations_month: 10, pro_model: false, surveys: true,
  },
  pro: {
    label: "Pro", messages_day: 1500, images_day: 40, videos_month: 10, speech: true, music: true, research_day: 200,
    apps: 30, agent_active: 10, agent_steps_day: 2500, agent_max_steps: 2000, cloud_mb: 5120, file_mb: 100,
    presentations_month: 40, pro_model: true, surveys: true,
  },
  business: {
    label: "Business", messages_day: 4000, images_day: 100, videos_month: 40, speech: true, music: true, research_day: 600,
    apps: 30, agent_active: 25, agent_steps_day: 8000, agent_max_steps: 5000, cloud_mb: 20480, file_mb: 500,
    presentations_month: 100, pro_model: true, surveys: true,
  },
};

export const DEFAULT_MODELS = {
  chat: "automatic",
  pro: "claude-sonnet-5",
  agent: "claude_opus_5_5",
  fast: "gemini_3_8_flash",
  research: "gemini_3_8_flash",
  vision: "automatic",
  tournament: ["automatic", "claude-sonnet-5", "gemini_3_8_flash", "gpt_6_luna", "glm_5_2"],
};

// Welche Verbrauchsart über welchen Zeitraum gegen welches Limit läuft.
const KIND_RULES = {
  message: { period: "day", limit: "messages_day", label: "Nachrichten pro Tag" },
  image: { period: "day", limit: "images_day", label: "Bilder pro Tag", credits: "image_credits" },
  video: { period: "month", limit: "videos_month", label: "Videos pro Monat", credits: "video_credits" },
  research: { period: "day", limit: "research_day", label: "Recherchen pro Tag" },
  agent_step: { period: "day", limit: "agent_steps_day", label: "Agenten-Schritte pro Tag" },
  presentation: { period: "month", limit: "presentations_month", label: "Präsentationen pro Monat" },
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
    planKey,
    limits: plans[planKey],
    isAdmin,
    unlimited: isAdmin || account.vip === true,
  };
}

export async function usedAmount(ctx, kind, period) {
  const query = { user_id: ctx.user.id, kind, ...(period === "day" ? { day: dayKey() } : { month: monthKey() }) };
  try {
    const res = await ctx.sr.entities.UsageLedger.aggregate({ query, groupBy: "kind", sum: ["amount"] });
    const row = (res?.rows || [])[0];
    if (row) return Number(row.sum_amount ?? row.count ?? 0);
    return 0;
  } catch {
    const page = await ctx.sr.entities.UsageLedger.filter(query, { limit: 500 });
    return pageItems(page).reduce((n, r) => n + (Number(r.amount) || 0), 0);
  }
}

// Prüft, ob die Aktion erlaubt ist. Wirft 429 mit deutscher Meldung, wenn nicht.
export async function checkLimit(ctx, kind, amount = 1) {
  if (ctx.unlimited) return { source: "unlimited" };
  const rule = KIND_RULES[kind];
  if (!rule) return { source: "none" };
  const limit = Number(ctx.limits[rule.limit] ?? 0);
  const used = await usedAmount(ctx, kind, rule.period);
  if (used + amount <= limit) return { source: "plan", used, limit };
  if (rule.credits && (ctx.account[rule.credits] || 0) >= amount) return { source: "credits" };
  const msg = limit <= 0
    ? `Diese Funktion ist im ${ctx.limits.label}-Plan nicht enthalten.`
    : `Limit erreicht: ${limit} ${rule.label} im ${ctx.limits.label}-Plan.`;
  throw new ApiError(429, msg, "limit", { kind, limit, used });
}

export async function record(ctx, kind, amount = 1, extra = {}, decision = null) {
  const rule = KIND_RULES[kind];
  if (decision?.source === "credits" && rule?.credits) {
    const left = Math.max(0, (ctx.account[rule.credits] || 0) - amount);
    ctx.account = await ctx.sr.entities.Account.update(ctx.account.id, { [rule.credits]: left });
  }
  try {
    await ctx.sr.entities.UsageLedger.create({
      user_id: ctx.user.id, kind, amount, day: dayKey(), month: monthKey(), model: extra.model || "", ref: extra.ref || "",
    });
  } catch { /* Verbrauch darf die Antwort nicht verhindern */ }
}

export function requireFeature(ctx, flag, label) {
  if (ctx.unlimited) return;
  if (!ctx.limits[flag]) throw new ApiError(403, `${label} ist ab einem höheren Plan verfügbar.`, "plan", { feature: flag });
}

export async function usageSummary(ctx) {
  const out = {};
  for (const [kind, rule] of Object.entries(KIND_RULES)) {
    out[kind] = { used: await usedAmount(ctx, kind, rule.period), limit: ctx.unlimited ? null : Number(ctx.limits[rule.limit] ?? 0), period: rule.period };
  }
  return out;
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
    limits: ctx.limits,
    since: a.created_date || nowIso(),
  };
}
