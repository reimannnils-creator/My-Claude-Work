// Admin-Bereich: Nutzer, Pläne, Codes, Ankündigungen, Einstellungen (Prompts, Modelle, Limits), Meldungen, Statistik.
import { ApiError, nowIso, str, int, bool, randomCode, pageItems, listAll, firstWhere, dayKey, monthKey, safeJson, clip } from "@/lib/server/util.server";
import { DEFAULT_PLANS, DEFAULT_MODELS, DEFAULT_COSTS, AGENT_STEP_COSTS, TIERS, getAccount } from "@/lib/server/plans.server";
import { PROMPTS } from "@/lib/server/prompts.server";
import { selfTest, maintenance } from "@/lib/server/cron.server";

async function audit(ctx, action, target, detail = {}) {
  try {
    await ctx.sr.entities.AdminAudit.create({ admin_id: ctx.user.id, admin_email: ctx.user.email, action, target: String(target || ""), detail });
  } catch { /* Protokoll darf nichts blockieren */ }
}

async function setSetting(ctx, key, value) {
  const existing = await firstWhere(ctx.sr.entities.AppSetting, { key });
  if (value === null || value === undefined || value === "") {
    if (existing) await ctx.sr.entities.AppSetting.delete(existing.id);
    return null;
  }
  const v = typeof value === "string" ? value : JSON.stringify(value);
  if (existing) return ctx.sr.entities.AppSetting.update(existing.id, { value: v });
  return ctx.sr.entities.AppSetting.create({ key, value: v });
}

export async function adminAction(ctx, action, b, origin) {
  const sr = ctx.sr;
  switch (action) {
    case "stats": {
      const today = dayKey();
      const month = monthKey();
      const [users, accounts, chats, tasks, activeTasks, media, reports] = await Promise.all([
        sr.entities.User.count({}).catch(() => 0),
        listAll(sr.entities.Account, {}, "-created_date", 5000),
        sr.entities.Chat.count({}).catch(() => 0),
        sr.entities.AgentTask.count({}).catch(() => 0),
        sr.entities.AgentTask.count({ status: { $in: ["queued", "running", "waiting", "sleeping"] } }).catch(() => 0),
        sr.entities.Media.count({}).catch(() => 0),
        sr.entities.Report.count({ status: "open" }).catch(() => 0),
      ]);
      const plans = {};
      for (const a of accounts) plans[a.plan || "free"] = (plans[a.plan || "free"] || 0) + 1;
      let usageToday = {};
      let usageMonth = {};
      try {
        const r1 = await sr.entities.UsageLedger.aggregate({ query: { day: today }, groupBy: "kind", sum: ["amount"] });
        for (const row of r1?.rows || []) usageToday[row.kind] = Number(row.sum_amount ?? 0);
        const r2 = await sr.entities.UsageLedger.aggregate({ query: { month }, groupBy: "kind", sum: ["amount"] });
        for (const row of r2?.rows || []) usageMonth[row.kind] = Number(row.sum_amount ?? 0);
      } catch {
        usageToday = { hinweis: "Auswertung nicht verfügbar" };
      }
      return { users, plans, chats, agent_tasks: tasks, agent_active: activeTasks, media, open_reports: reports, usage_today: usageToday, usage_month: usageMonth };
    }
    case "users": {
      const q = str(b.q, 100).trim();
      const query = q ? { $or: [{ email: { $regex: q, $options: "i" } }, { full_name: { $regex: q, $options: "i" } }] } : {};
      const users = pageItems(await sr.entities.User.filter(query, { sort: "-created_date", limit: int(b.limit, 50, 1, 200) }));
      const accounts = await listAll(sr.entities.Account, { user_id: { $in: users.map((u) => u.id) } }, "-created_date", 200);
      const byUser = Object.fromEntries(accounts.map((a) => [a.user_id, a]));
      return { items: users.map((u) => ({ id: u.id, email: u.email, full_name: u.full_name, role: u.role, created_date: u.created_date, kids_mode: !!u.kids_mode, account: byUser[u.id] || null })) };
    }
    case "user/get": {
      const u = await sr.entities.User.get(str(b.id, 40)).catch(() => null);
      if (!u) throw new ApiError(404, "Nutzer nicht gefunden.");
      const account = await getAccount(sr, u);
      const [chats, tasks, usage] = await Promise.all([
        sr.entities.Chat.count({ owner_id: u.id }).catch(() => 0),
        pageItems(await sr.entities.AgentTask.filter({ owner_id: u.id }, { sort: "-updated_date", limit: 20 })).map((t) => ({ id: t.id, title: t.title, status: t.status, step_count: t.step_count, updated_date: t.updated_date })),
        pageItems(await sr.entities.UsageLedger.filter({ user_id: u.id, month: monthKey() }, { limit: 500 })),
      ]);
      const sum = {};
      for (const r of usage) sum[r.kind] = (sum[r.kind] || 0) + (Number(r.amount) || 0);
      return { user: { id: u.id, email: u.email, full_name: u.full_name, role: u.role, created_date: u.created_date }, account, chats, tasks, usage_month: sum };
    }
    case "user/set_plan": {
      const u = await sr.entities.User.get(str(b.id, 40)).catch(() => null);
      if (!u) throw new ApiError(404, "Nutzer nicht gefunden.");
      const acc = await getAccount(sr, u);
      const plan = ["free", "plus", "pro", "business"].includes(b.plan) ? b.plan : "free";
      const months = int(b.months, 0, 0, 120);
      const patch = { plan, plan_source: plan === "free" ? "free" : "admin", plan_expires_at: months > 0 ? new Date(Date.now() + months * 30.44 * 864e5).toISOString() : null };
      if ("vip" in b) patch.vip = bool(b.vip);
      if ("image_credits" in b) patch.image_credits = int(b.image_credits, 0, 0, 100000);
      if ("video_credits" in b) patch.video_credits = int(b.video_credits, 0, 0, 100000);
      if ("note" in b) patch.note = str(b.note, 1000);
      await audit(ctx, "user.set_plan", u.id, patch);
      return { account: await sr.entities.Account.update(acc.id, patch) };
    }
    case "user/ban": {
      const u = await sr.entities.User.get(str(b.id, 40)).catch(() => null);
      if (!u) throw new ApiError(404, "Nutzer nicht gefunden.");
      if (u.id === ctx.user.id) throw new ApiError(400, "Du kannst dich nicht selbst sperren.");
      const acc = await getAccount(sr, u);
      await audit(ctx, b.banned ? "user.ban" : "user.unban", u.id, { reason: str(b.reason, 500) });
      return { account: await sr.entities.Account.update(acc.id, { banned: bool(b.banned), note: str(b.reason, 500) || acc.note || "" }) };
    }
    case "user/role": {
      const u = await sr.entities.User.get(str(b.id, 40)).catch(() => null);
      if (!u) throw new ApiError(404, "Nutzer nicht gefunden.");
      if (u.id === ctx.user.id) throw new ApiError(400, "Deine eigene Rolle kannst du hier nicht ändern.");
      const role = b.role === "admin" ? "admin" : "user";
      await sr.entities.User.update(u.id, { role });
      await audit(ctx, "user.role", u.id, { role });
      return { ok: true, role };
    }

    case "codes/list":
      return { items: pageItems(await sr.entities.DiscountCode.filter({}, { sort: "-created_date", limit: 200 })) };
    case "codes/save": {
      const data = {
        code: (str(b.code, 40).toUpperCase().replace(/[^A-Z0-9-]/g, "") || randomCode(8)),
        label: str(b.label, 120), kind: b.kind === "credits" ? "credits" : "plan", plan: ["plus", "pro", "business"].includes(b.plan) ? b.plan : "plus",
        months: int(b.months, 1, 0, 120), image_credits: int(b.image_credits, 0, 0, 100000), video_credits: int(b.video_credits, 0, 0, 100000),
        valid_until: b.valid_until || null, max_redemptions: int(b.max_redemptions, 1, 1, 1000000), active: b.active !== false,
      };
      if (!b.id && (await firstWhere(sr.entities.DiscountCode, { code: data.code }))) throw new ApiError(409, "Diesen Code gibt es schon.");
      const rec = b.id ? await sr.entities.DiscountCode.update(b.id, data) : await sr.entities.DiscountCode.create({ ...data, redemptions: 0 });
      await audit(ctx, b.id ? "code.update" : "code.create", rec.code, data);
      return { code: rec };
    }
    case "codes/delete": {
      await sr.entities.DiscountCode.delete(str(b.id, 40));
      await audit(ctx, "code.delete", b.id);
      return { ok: true };
    }

    case "announcements/list":
      return { items: pageItems(await sr.entities.Announcement.filter({}, { sort: "-created_date", limit: 50 })) };
    case "announcements/save": {
      const data = { text: str(b.text, 600), level: ["info", "warning", "success"].includes(b.level) ? b.level : "info", active: b.active !== false, until: b.until || null };
      const rec = b.id ? await sr.entities.Announcement.update(b.id, data) : await sr.entities.Announcement.create(data);
      await audit(ctx, "announcement.save", rec.id, data);
      return { announcement: rec };
    }
    case "announcements/delete":
      await sr.entities.Announcement.delete(str(b.id, 40));
      await audit(ctx, "announcement.delete", b.id);
      return { ok: true };

    case "settings/get": {
      const rows = pageItems(await sr.entities.AppSetting.filter({}, { limit: 300 }));
      const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
      return {
        settings: map,
        defaults: { plans: DEFAULT_PLANS, models: DEFAULT_MODELS, prompts: PROMPTS, units: { actions: DEFAULT_COSTS, agent: AGENT_STEP_COSTS, tiers: Object.fromEntries(TIERS.map((t) => [t.id, t.cost])) }, tier_models: Object.fromEntries(TIERS.map((t) => [t.id, t.model])) },
        prompt_keys: Object.keys(PROMPTS),
      };
    }
    case "settings/set": {
      const key = str(b.key, 120);
      const allowed = /^(prompt\.[a-z_]+|model\.(chat|pro|agent|fast|research|vision|tournament)|plans|units\.costs|tier\.(mini|go|standard|pro|ultra)\.model|public_origin|ios_bundle_id|support_email|impressum|datenschutz|maintenance_message)$/;
      if (!allowed.test(key)) throw new ApiError(400, "Diese Einstellung gibt es nicht.");
      if ((key === "plans" || key === "units.costs") && b.value && !safeJson(typeof b.value === "string" ? b.value : JSON.stringify(b.value), null)) throw new ApiError(400, "Pläne und Einheiten müssen gültiges JSON sein.");
      const rec = await setSetting(ctx, key, b.value);
      await audit(ctx, "setting.set", key, { value: clip(typeof b.value === "string" ? b.value : JSON.stringify(b.value), 2000) });
      return { setting: rec };
    }

    case "reports/list":
      return { items: pageItems(await sr.entities.Report.filter(b.status ? { status: b.status } : {}, { sort: "-created_date", limit: 100 })) };
    case "reports/resolve": {
      const status = b.status === "dismissed" ? "dismissed" : "done";
      await audit(ctx, "report." + status, b.id);
      return { report: await sr.entities.Report.update(str(b.id, 40), { status }) };
    }

    case "audit":
      return { items: pageItems(await sr.entities.AdminAudit.filter({}, { sort: "-created_date", limit: int(b.limit, 100, 1, 300) })) };

    case "agents": {
      const items = pageItems(await sr.entities.AgentTask.filter(b.status ? { status: b.status } : {}, { sort: "-updated_date", limit: 100 }));
      return { items: items.map(({ transcript, ...t }) => t) };
    }
    case "agents/stop": {
      await audit(ctx, "agent.stop", b.id);
      return { task: await sr.entities.AgentTask.update(str(b.id, 40), { status: "stopped", finished_at: nowIso(), lock_until: null }) };
    }

    case "selftest":
      return selfTest(ctx.base44);
    case "maintenance":
      await audit(ctx, "maintenance.run", "");
      return maintenance(ctx.base44);

    case "notify": {
      // Mitteilung an einen oder alle Nutzer
      const title = str(b.title, 120);
      const body = str(b.body, 600);
      if (!title) throw new ApiError(400, "Titel fehlt.");
      let ids = b.user_id ? [str(b.user_id, 40)] : [];
      if (b.all) ids = (await listAll(sr.entities.User, {}, "-created_date", 5000)).map((u) => u.id);
      for (const id of ids) await sr.entities.Notification.create({ owner_id: id, title, body, link: str(b.link, 300), read: false }).catch(() => {});
      await audit(ctx, "notify", b.all ? "alle" : b.user_id, { title, count: ids.length });
      return { sent: ids.length };
    }

    default:
      throw new ApiError(404, `Unbekannte Admin-Aktion: ${action}`, "unknown_action");
  }
}
