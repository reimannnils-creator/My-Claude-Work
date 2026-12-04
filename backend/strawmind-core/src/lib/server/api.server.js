// Die API für die native App: POST /api/v1/<aktion> mit JSON (Upload: multipart).
import { waitUntil } from "base44:runtime";
import { ApiError, errorResponse, nowIso, clip, str, int, bool, randomCode, slugify, pageItems, firstWhere, listAll, addMinutes, dayKey } from "@/lib/server/util.server";
import { buildContext, publicAccount, usageSummary, checkLimit, record, requireFeature, AGENT_MODELS, unitCost, tierList, defaultTier, resolveTier, costTable, UNIT } from "@/lib/server/plans.server";
import { sendChat } from "@/lib/server/chat.server";
import { createAgentTask, runTask, agentControl, publicTask, assertAgentModel } from "@/lib/server/agent.server";
import { uploadPrivate, uploadPublic, signedUrl, mimeOf, markdownToHtml } from "@/lib/server/files.server";
import { complete, quick } from "@/lib/server/llm.server";
import { designWidget, saveWidget, WIDGET_SIZES } from "@/lib/server/widgets.server";
import { verifyJws, PRODUCTS, accountToken } from "@/lib/server/storekit.server";
import { adminAction } from "@/lib/server/admin.server";
import { refreshDoc } from "@/lib/server/cron.server";
import { startMusic, maxMusicSeconds, MUSIC_STYLES, MUSIC_MOODS } from "@/lib/server/music.server";
import { runAssist, ASSIST_TASKS } from "@/lib/server/assist.server";

const LIST_FIELDS = (items, fields) => items.map((x) => Object.fromEntries(fields.map((f) => [f, x[f] ?? null])));
const owns = (ctx, rec) => rec && (rec.owner_id === ctx.user.id || rec.created_by_id === ctx.user.id);

/// Ein Song, der nach 6 Minuten noch „pending“ ist, gilt als fehlgeschlagen (Hintergrundlauf abgebrochen).
async function expireMusic(ctx, m) {
  const meta = m.meta || {};
  if (meta.status !== "pending") return m;
  const age = Date.now() - new Date(meta.started_at || m.created_date).getTime();
  if (age < 6 * 60000) return m;
  const next = { ...meta, status: "failed", error: "Die Erzeugung wurde abgebrochen. Es wurden keine Einheiten berechnet." };
  await ctx.sr.entities.Media.update(m.id, { meta: next }).catch(() => {});
  return { ...m, meta: next };
}

async function getOwned(ctx, entity, id) {
  const rec = await ctx.sr.entities[entity].get(id).catch(() => null);
  if (!owns(ctx, rec)) throw new ApiError(404, "Nicht gefunden.", "not_found");
  return rec;
}

async function ownedList(ctx, entity, query = {}, sort = "-updated_date", limit = 100) {
  return pageItems(await ctx.sr.entities[entity].filter({ owner_id: ctx.user.id, ...query }, { sort, limit: Math.min(limit, 200) }));
}

function userView(u) {
  return {
    id: u.id, email: u.email, full_name: u.full_name || "", role: u.role || "user",
    display_name: u.display_name || u.full_name || "", language: u.language || "de", design_style: u.design_style || "classic",
    theme: u.theme || "strawmind", appearance: u.appearance || "system", kids_mode: !!u.kids_mode, voice: u.voice || "river",
    ai_consent_at: u.ai_consent_at || null, avatar_url: u.avatar_url || "", bio: u.bio || "", memory_enabled: u.memory_enabled !== false,
    created_date: u.created_date,
  };
}

function originOf(request, ctx) {
  if (ctx?.settings?.public_origin) return ctx.settings.public_origin.replace(/\/$/, "");
  try {
    const u = new URL(request.url);
    const host = request.headers.get("x-forwarded-host") || u.host;
    return `https://${host}`;
  } catch {
    return "https://strawmind.net";
  }
}

const USER_OWNED = ["Chat", "Project", "Memory", "Media", "CloudFile", "Note", "CalEvent", "QRLink", "Survey", "LivingDoc", "DocVersion", "Tournament", "UserApp", "Presentation", "AgentEvent", "AgentFile", "AgentTask", "Notification"];

export async function handleApi(request, action, routeContext) {
  try {
    const base44 = routeContext.getBase44();
    const ctx = await buildContext(base44, routeContext.user);
    const origin = originOf(request, ctx);
    let body = {};
    const type = request.headers.get("content-type") || "";
    if (request.method === "POST" && type.includes("application/json")) body = await request.json().catch(() => ({}));
    else if (request.method === "GET") body = Object.fromEntries(new URL(request.url).searchParams.entries());

    const a = String(action || "").replace(/^\/+|\/+$/g, "");
    if (a.startsWith("admin/")) {
      if (!ctx.isAdmin) throw new ApiError(403, "Nur für Admins.", "forbidden");
      return Response.json(await adminAction(ctx, a.slice(6), body, origin));
    }
    const result = await route(ctx, a, body, request, origin);
    if (result instanceof Response) return result;
    return Response.json(result ?? { ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

async function route(ctx, a, b, request, origin) {
  const sr = ctx.sr;
  const uid = ctx.user.id;
  switch (a) {
    // ---------------- Konto ----------------
    case "me": {
      const [announcements, unread] = await Promise.all([
        pageItems(await sr.entities.Announcement.filter({ active: true }, { sort: "-created_date", limit: 5 })).filter((x) => !x.until || new Date(x.until) > new Date()),
        sr.entities.Notification.count({ owner_id: uid, read: false }).catch(() => 0),
      ]);
      return {
        user: userView(ctx.user),
        account: publicAccount(ctx),
        usage: await usageSummary(ctx),
        announcements: LIST_FIELDS(announcements, ["id", "text", "level", "created_date"]),
        unread_notifications: unread,
        store: { products: Object.keys(PRODUCTS), account_token: accountToken(uid) },
        tiers: tierList(ctx),
        default_tier: defaultTier(ctx),
        units: costTable(ctx),
        server_time: nowIso(),
      };
    }
    case "me/update": {
      const allowed = ["display_name", "language", "design_style", "theme", "appearance", "kids_mode", "voice", "avatar_url", "bio", "memory_enabled"];
      const patch = {};
      for (const k of allowed) if (k in b) patch[k] = typeof b[k] === "string" ? str(b[k], k === "bio" ? 2000 : 300) : b[k];
      const updated = await ctx.base44.auth.updateMe(patch);
      return { user: userView({ ...ctx.user, ...patch, ...(updated || {}) }) };
    }
    case "me/consent": {
      const value = b.accepted ? nowIso() : null;
      await ctx.base44.auth.updateMe({ ai_consent_at: value });
      return { ai_consent_at: value };
    }
    case "me/export": {
      const data = { exported_at: nowIso(), user: userView(ctx.user), account: publicAccount(ctx) };
      for (const ent of ["Chat", "Project", "Memory", "Note", "CalEvent", "Media", "CloudFile", "Survey", "LivingDoc", "UserApp", "Presentation", "AgentTask", "QRLink"]) {
        data[ent] = await listAll(sr.entities[ent], { owner_id: uid }, "-created_date", 1000).catch(() => []);
      }
      const uri = await uploadPrivate(sr, `strawmind-export-${dayKey()}.json`, JSON.stringify(data, null, 2), "application/json");
      return { url: await signedUrl(sr, uri, 3600) };
    }
    case "me/delete": {
      if (b.confirm !== "LÖSCHEN") throw new ApiError(400, "Bitte zur Bestätigung LÖSCHEN eingeben.", "confirm");
      for (const ent of USER_OWNED) {
        try { await sr.entities[ent].deleteMany({ owner_id: uid }); } catch { /* weiter */ }
        try { await sr.entities[ent].deleteMany({ created_by_id: uid }); } catch { /* weiter */ }
      }
      for (const ent of ["UsageLedger", "Subscription", "CodeRedemption"]) {
        try { await sr.entities[ent].deleteMany({ user_id: uid }); } catch { /* weiter */ }
      }
      try { await sr.entities.Account.deleteMany({ user_id: uid }); } catch { /* weiter */ }
      try {
        await sr.entities.User.delete(uid);
      } catch (e) {
        // Daten sind weg; das Anmeldekonto entfernt dann ein Admin (Meldung im Admin-Bereich).
        await sr.entities.Report.create({ kind: "account_delete", ref_id: uid, reason: `Konto ${ctx.user.email} bitte endgültig entfernen (${e.message})`, reporter_id: uid, status: "open" }).catch(() => {});
        return { deleted: true, pending_login_removal: true };
      }
      return { deleted: true };
    }
    case "notifications/list":
      return { items: await ownedList(ctx, "Notification", {}, "-created_date", 50) };
    case "notifications/read": {
      const items = await ownedList(ctx, "Notification", { read: false }, "-created_date", 200);
      for (const n of items) if (!b.ids || b.ids.includes(n.id)) await sr.entities.Notification.update(n.id, { read: true }).catch(() => {});
      return { ok: true };
    }

    // ---------------- Codes, Einladungen, Abo ----------------
    case "code/redeem": {
      const code = str(b.code, 40).toUpperCase().trim();
      const dc = await firstWhere(sr.entities.DiscountCode, { code });
      if (!dc || !dc.active) throw new ApiError(404, "Diesen Code gibt es nicht oder er ist nicht mehr aktiv.", "code");
      if (dc.valid_until && new Date(dc.valid_until) < new Date()) throw new ApiError(410, "Dieser Code ist abgelaufen.", "code");
      if ((dc.redemptions || 0) >= (dc.max_redemptions || 1)) throw new ApiError(410, "Dieser Code wurde schon zu oft eingelöst.", "code");
      if (await firstWhere(sr.entities.CodeRedemption, { code_id: dc.id, user_id: uid })) throw new ApiError(409, "Du hast diesen Code bereits eingelöst.", "code");
      const patch = {};
      let text = "";
      if (dc.kind === "credits") {
        patch.image_credits = (ctx.account.image_credits || 0) + (dc.image_credits || 0);
        patch.video_credits = (ctx.account.video_credits || 0) + (dc.video_credits || 0);
        text = `${dc.image_credits || 0} Bild- und ${dc.video_credits || 0} Video-Guthaben gutgeschrieben.`;
      } else {
        const months = int(dc.months, 1, 0, 120);
        patch.plan = dc.plan || "plus";
        patch.plan_source = "code";
        patch.plan_expires_at = months > 0 ? new Date(Date.now() + months * 30.44 * 864e5).toISOString() : null;
        text = `${(dc.plan || "plus").toUpperCase()}-Plan ${months > 0 ? `für ${months} Monat${months > 1 ? "e" : ""}` : "dauerhaft"} freigeschaltet.`;
      }
      await sr.entities.Account.update(ctx.account.id, patch);
      await sr.entities.CodeRedemption.create({ code_id: dc.id, code, user_id: uid, grants: patch });
      await sr.entities.DiscountCode.update(dc.id, { redemptions: (dc.redemptions || 0) + 1 });
      return { ok: true, message: text, label: dc.label || "" };
    }
    case "invite/info": {
      const inv = await firstWhere(sr.entities.Invite, { code: str(b.code, 20).toUpperCase() });
      if (!inv || !inv.active || (inv.uses || 0) >= (inv.max_uses || 1)) return { valid: false };
      return { valid: true, plan: inv.plan, months: inv.months, remaining: (inv.max_uses || 1) - (inv.uses || 0) };
    }
    case "invite/redeem": {
      const inv = await firstWhere(sr.entities.Invite, { code: str(b.code, 20).toUpperCase() });
      if (!inv || !inv.active || (inv.uses || 0) >= (inv.max_uses || 1)) throw new ApiError(410, "Diese Einladung ist ungültig oder aufgebraucht.", "invite");
      if ((inv.used_by || []).includes(uid)) throw new ApiError(409, "Du hast diese Einladung bereits eingelöst.", "invite");
      const months = int(inv.months, 1, 1, 24);
      await sr.entities.Account.update(ctx.account.id, { plan: inv.plan || "plus", plan_source: "invite", plan_expires_at: new Date(Date.now() + months * 30.44 * 864e5).toISOString() });
      await sr.entities.Invite.update(inv.id, { uses: (inv.uses || 0) + 1, used_by: [...(inv.used_by || []), uid] });
      return { ok: true, message: `${(inv.plan || "plus").toUpperCase()} für ${months} Monat${months > 1 ? "e" : ""} freigeschaltet.` };
    }
    case "invites/list":
      if (ctx.planKey !== "business" && !ctx.isAdmin) throw new ApiError(403, "Einladungen gibt es im Business-Plan.", "plan");
      return { items: pageItems(await sr.entities.Invite.filter({ owner_id: uid }, { sort: "-created_date", limit: 100 })) };
    case "invites/create": {
      if (ctx.planKey !== "business" && !ctx.isAdmin) throw new ApiError(403, "Einladungen gibt es im Business-Plan.", "plan");
      const inv = await sr.entities.Invite.create({ code: randomCode(7), owner_id: uid, plan: "plus", months: int(b.months, 1, 1, 12), max_uses: int(b.max_uses, 5, 1, 10), uses: 0, used_by: [], active: true });
      return { invite: inv, url: `${origin}/invite/${inv.code}` };
    }
    case "invites/revoke": {
      const inv = await sr.entities.Invite.get(str(b.id, 40)).catch(() => null);
      if (!inv || (inv.owner_id !== uid && !ctx.isAdmin)) throw new ApiError(404, "Nicht gefunden.");
      await sr.entities.Invite.update(inv.id, { active: false });
      return { ok: true };
    }
    case "store/verify": {
      const payload = await verifyJws(b.jws).catch((e) => { throw new ApiError(400, "Kauf konnte nicht geprüft werden: " + e.message, "store"); });
      const expected = ctx.settings.ios_bundle_id || "com.nilsreimann.strawmind";
      if (payload.bundleId !== expected) throw new ApiError(400, "Kauf gehört zu einer anderen App.", "store");
      if (payload.appAccountToken && payload.appAccountToken.toLowerCase() !== accountToken(uid)) throw new ApiError(403, "Kauf gehört zu einem anderen Konto.", "store");
      const product = PRODUCTS[payload.productId];
      if (!product) throw new ApiError(400, "Unbekanntes Produkt.", "store");
      const expires = payload.expiresDate ? new Date(payload.expiresDate).toISOString() : null;
      const active = !payload.revocationDate && (!expires || new Date(expires) > new Date());
      const existing = await firstWhere(sr.entities.Subscription, { original_transaction_id: String(payload.originalTransactionId) });
      const rec = { user_id: uid, product_id: payload.productId, original_transaction_id: String(payload.originalTransactionId), transaction_id: String(payload.transactionId), plan: product.plan, expires_at: expires, environment: payload.environment || "", status: active ? "active" : "expired" };
      if (existing && existing.user_id !== uid) throw new ApiError(409, "Dieses Abo ist bereits mit einem anderen Konto verbunden.", "store");
      if (existing) await sr.entities.Subscription.update(existing.id, rec); else await sr.entities.Subscription.create(rec);
      if (active) await sr.entities.Account.update(ctx.account.id, { plan: product.plan, plan_source: "store", plan_expires_at: expires });
      return { ok: true, plan: active ? product.plan : ctx.planKey, expires_at: expires, active };
    }

    // ---------------- Chats ----------------
    case "chat/send":
      return sendChat(ctx, b, origin);
    case "chats/list": {
      const q = { ...(b.project_id ? { project_id: b.project_id } : {}) };
      const items = await ownedList(ctx, "Chat", q, "-updated_date", int(b.limit, 100, 1, 200));
      return { items: LIST_FIELDS(items, ["id", "title", "pinned", "project_id", "last_preview", "summary", "tags", "mode", "updated_date", "created_date"]) };
    }
    case "chats/get":
      return { chat: await getOwned(ctx, "Chat", str(b.id, 40)) };
    case "chats/update": {
      const chat = await getOwned(ctx, "Chat", str(b.id, 40));
      const patch = {};
      if ("title" in b) patch.title = str(b.title, 80);
      if ("pinned" in b) patch.pinned = bool(b.pinned);
      if ("project_id" in b) patch.project_id = b.project_id ? str(b.project_id, 40) : "";
      return { chat: await sr.entities.Chat.update(chat.id, patch) };
    }
    case "chats/delete": {
      const chat = await getOwned(ctx, "Chat", str(b.id, 40));
      await sr.entities.Chat.delete(chat.id);
      return { ok: true };
    }
    case "chats/import": {
      const messages = (b.messages || []).slice(-200).map((m) => ({ id: m.id || randomCode(10), role: m.role === "user" ? "user" : "assistant", text: str(m.text, 40000), cards: [], tools: [], created: m.created || nowIso() }));
      const chat = await sr.entities.Chat.create({ title: str(b.title || "Importierter Chat", 80), messages, owner_id: uid, last_preview: clip(messages.at(-1)?.text || "", 140) });
      return { chat };
    }

    // ---------------- Projekte & Gedächtnis ----------------
    case "projects/list":
      return { items: await ownedList(ctx, "Project", {}, "name", 100) };
    case "projects/save": {
      const data = { name: str(b.name, 80) || "Projekt", description: str(b.description, 1000), instructions: str(b.instructions, 4000), color: str(b.color, 20) || "orange", symbol: str(b.symbol, 40) || "folder" };
      if (b.id) { await getOwned(ctx, "Project", b.id); return { project: await sr.entities.Project.update(b.id, data) }; }
      return { project: await sr.entities.Project.create({ ...data, owner_id: uid }) };
    }
    case "projects/delete": {
      const p = await getOwned(ctx, "Project", str(b.id, 40));
      const chats = await ownedList(ctx, "Chat", { project_id: p.id }, "-updated_date", 200);
      for (const c of chats) await sr.entities.Chat.update(c.id, { project_id: "" }).catch(() => {});
      await sr.entities.Project.delete(p.id);
      return { ok: true };
    }
    case "memory/list":
      return { items: await ownedList(ctx, "Memory", {}, "-created_date", 200), enabled: ctx.user.memory_enabled !== false };
    case "memory/add":
      return { memory: await sr.entities.Memory.create({ text: str(b.text, 300), source: "user", owner_id: uid }) };
    case "memory/delete": {
      const m = await getOwned(ctx, "Memory", str(b.id, 40));
      await sr.entities.Memory.delete(m.id);
      return { ok: true };
    }
    case "memory/clear":
      await sr.entities.Memory.deleteMany({ owner_id: uid }).catch(() => {});
      return { ok: true };

    // ---------------- Dateien ----------------
    case "upload": {
      const form = await request.formData();
      const file = form.get("file");
      if (!file || typeof file === "string") throw new ApiError(400, "Keine Datei.", "file");
      const sizeMb = file.size / 1048576;
      if (!ctx.unlimited && sizeMb > Number(ctx.limits.file_mb || 5)) throw new ApiError(413, `Datei zu groß (höchstens ${ctx.limits.file_mb} MB im Plan).`, "limit");
      const name = str(file.name || "datei", 120);
      const mime = file.type || mimeOf(name);
      const save = form.get("save") === "true";
      if (save && !ctx.unlimited) {
        const files = await ownedList(ctx, "CloudFile", {}, "-created_date", 200);
        const usedMb = files.reduce((n, f) => n + (f.size || 0), 0) / 1048576;
        if (usedMb + sizeMb > Number(ctx.limits.cloud_mb || 50)) throw new ApiError(413, `StrawCloud ist voll (${ctx.limits.cloud_mb} MB).`, "limit");
      }
      const file_uri = await uploadPrivate(sr, name, file, mime);
      let rec = null;
      if (save) rec = await sr.entities.CloudFile.create({ name, mime, size: file.size, file_uri, folder: str(form.get("folder") || "", 80), source: "upload", owner_id: uid });
      return { file_uri, url: await signedUrl(sr, file_uri, 3600), name, mime, size: file.size, kind: mime.startsWith("image/") ? "image" : "file", file_id: rec?.id || null };
    }
    case "files/sign": {
      let uri = b.file_uri;
      if (b.file_id) uri = (await getOwned(ctx, "CloudFile", str(b.file_id, 40))).file_uri;
      if (!uri) throw new ApiError(400, "Keine Datei angegeben.");
      return { url: await signedUrl(sr, uri, int(b.expires, 3600, 60, 86400)) };
    }
    case "cloud/list": {
      const items = await ownedList(ctx, "CloudFile", b.folder ? { folder: b.folder } : {}, "-created_date", 200);
      const used = items.reduce((n, f) => n + (f.size || 0), 0);
      return { items, used_bytes: used, limit_mb: ctx.unlimited ? null : ctx.limits.cloud_mb };
    }
    case "cloud/rename": {
      const f = await getOwned(ctx, "CloudFile", str(b.id, 40));
      return { file: await sr.entities.CloudFile.update(f.id, { name: str(b.name, 120) || f.name, folder: "folder" in b ? str(b.folder, 80) : f.folder }) };
    }
    case "cloud/delete": {
      const f = await getOwned(ctx, "CloudFile", str(b.id, 40));
      await sr.entities.CloudFile.delete(f.id);
      return { ok: true };
    }
    case "cloud/save_text": {
      const name = str(b.name, 120) || "notiz.txt";
      const data = String(b.content ?? "");
      const uri = await uploadPrivate(sr, name, data, mimeOf(name));
      return { file: await sr.entities.CloudFile.create({ name, mime: mimeOf(name), size: data.length, file_uri: uri, folder: str(b.folder, 80), source: str(b.source, 40) || "app", owner_id: uid }) };
    }

    // ---------------- Medien ----------------
    case "media/list": {
      const items = await ownedList(ctx, "Media", b.kind ? { kind: b.kind } : {}, "-created_date", int(b.limit, 120, 1, 200));
      return { items };
    }
    case "media/delete": {
      const m = await getOwned(ctx, "Media", str(b.id, 40));
      await sr.entities.Media.delete(m.id);
      return { ok: true };
    }

    // ---------------- Notizen & Termine ----------------
    case "notes/list":
      return { items: await ownedList(ctx, "Note", {}, "-updated_date", 200) };
    case "notes/save": {
      const data = { title: str(b.title, 200), body: str(b.body, 50000), tags: (b.tags || []).slice(0, 10).map((x) => str(x, 30)), pinned: bool(b.pinned), color: str(b.color, 20) || "yellow" };
      if (b.id) { await getOwned(ctx, "Note", b.id); return { note: await sr.entities.Note.update(b.id, data) }; }
      return { note: await sr.entities.Note.create({ ...data, owner_id: uid }) };
    }
    case "notes/delete": { const n = await getOwned(ctx, "Note", str(b.id, 40)); await sr.entities.Note.delete(n.id); return { ok: true }; }
    case "events/list": {
      const q = {};
      if (b.from || b.to) q.date = { ...(b.from ? { $gte: str(b.from, 10) } : {}), ...(b.to ? { $lte: str(b.to, 10) } : {}) };
      return { items: await ownedList(ctx, "CalEvent", q, "date", 200) };
    }
    case "events/save": {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(b.date || "")) throw new ApiError(400, "Datum fehlt.");
      const data = { title: str(b.title, 200), date: b.date, time: str(b.time, 5), end_time: str(b.end_time, 5), note: str(b.note, 4000), all_day: !b.time };
      if (b.id) { await getOwned(ctx, "CalEvent", b.id); return { event: await sr.entities.CalEvent.update(b.id, data) }; }
      return { event: await sr.entities.CalEvent.create({ ...data, owner_id: uid }) };
    }
    case "events/delete": { const e = await getOwned(ctx, "CalEvent", str(b.id, 40)); await sr.entities.CalEvent.delete(e.id); return { ok: true }; }

    // ---------------- QR ----------------
    case "qr/list":
      return { items: await ownedList(ctx, "QRLink", {}, "-created_date", 200), base_url: `${origin}/api/public/q/` };
    case "qr/create": {
      const target = str(b.target_url, 2000);
      if (!/^https?:\/\//i.test(target)) throw new ApiError(400, "Bitte eine vollständige URL mit https:// angeben.");
      const link = await sr.entities.QRLink.create({ code: randomCode(7), target_url: target, label: str(b.label, 120) || target, scans: 0, owner_id: uid });
      return { link, url: `${origin}/api/public/q/${link.code}` };
    }
    case "qr/delete": { const q = await getOwned(ctx, "QRLink", str(b.id, 40)); await sr.entities.QRLink.delete(q.id); return { ok: true }; }

    // ---------------- Umfragen ----------------
    case "surveys/list":
      return { items: await ownedList(ctx, "Survey", {}, "-created_date", 100), base_url: `${origin}/survey/` };
    case "surveys/save": {
      requireFeature(ctx, "surveys", "Umfragen");
      const questions = (b.questions || []).slice(0, 30).map((q, i) => ({ id: q.id || `q${i + 1}`, text: str(q.text, 300), type: ["single", "multi", "text"].includes(q.type) ? q.type : "single", options: (q.options || []).slice(0, 12).map((o) => str(o, 120)) }));
      if (!questions.length) throw new ApiError(400, "Mindestens eine Frage.");
      const data = { title: str(b.title, 120), description: str(b.description, 600), questions, is_active: b.is_active !== false };
      if (b.id) { await getOwned(ctx, "Survey", b.id); return { survey: await sr.entities.Survey.update(b.id, data) }; }
      return { survey: await sr.entities.Survey.create({ ...data, share_code: randomCode(6), owner_id: uid }) };
    }
    case "surveys/delete": {
      const s = await getOwned(ctx, "Survey", str(b.id, 40));
      await sr.entities.SurveyResponse.deleteMany({ survey_id: s.id }).catch(() => {});
      await sr.entities.Survey.delete(s.id);
      return { ok: true };
    }
    case "surveys/results": {
      const s = await getOwned(ctx, "Survey", str(b.id, 40));
      const responses = await listAll(sr.entities.SurveyResponse, { survey_id: s.id }, "-created_date", 2000);
      const results = s.questions.map((q) => {
        if (q.type === "text") return { id: q.id, text: q.text, type: q.type, answers: responses.map((r) => r.answers?.[q.id]).filter(Boolean).slice(0, 200) };
        const counts = Object.fromEntries(q.options.map((o) => [o, 0]));
        for (const r of responses) {
          const v = r.answers?.[q.id];
          for (const x of Array.isArray(v) ? v : [v]) if (x in counts) counts[x]++;
        }
        return { id: q.id, text: q.text, type: q.type, counts };
      });
      return { total: responses.length, results };
    }

    // ---------------- Lebende Dokumente ----------------
    case "docs/list":
      return { items: await ownedList(ctx, "LivingDoc", {}, "-updated_date", 100), base_url: `${origin}/api/public/doc/` };
    case "docs/save": {
      const urls = (b.source_urls || []).map((u) => str(u, 500)).filter((u) => /^https?:\/\//.test(u)).slice(0, 5);
      const data = { title: str(b.title, 120), source_urls: urls, schedule: ["hourly", "daily", "weekly"].includes(b.schedule) ? b.schedule : "daily", is_public: bool(b.is_public) };
      if ("content" in b) data.content = str(b.content, 100000);
      if (b.id) { await getOwned(ctx, "LivingDoc", b.id); return { doc: await sr.entities.LivingDoc.update(b.id, data) }; }
      return { doc: await sr.entities.LivingDoc.create({ ...data, owner_id: uid, version: 0 }) };
    }
    case "docs/delete": {
      const d = await getOwned(ctx, "LivingDoc", str(b.id, 40));
      await sr.entities.DocVersion.deleteMany({ doc_id: d.id }).catch(() => {});
      await sr.entities.LivingDoc.delete(d.id);
      return { ok: true };
    }
    case "docs/refresh": {
      const d = await getOwned(ctx, "LivingDoc", str(b.id, 40));
      const units = unitCost(ctx, "research");
      const dec = await checkLimit(ctx, "research", units);
      const changed = await refreshDoc(ctx.base44, d);
      await record(ctx, "research", units, { ref: d.id }, dec);
      return { changed, doc: await sr.entities.LivingDoc.get(d.id) };
    }
    case "docs/versions": {
      const d = await getOwned(ctx, "LivingDoc", str(b.id, 40));
      return { items: pageItems(await sr.entities.DocVersion.filter({ doc_id: d.id }, { sort: "-version", limit: 30 })) };
    }

    // ---------------- KI-Turniere ----------------
    case "tournaments/models":
      return { models: ctx.models.tournament };
    case "tournaments/list":
      return { items: await ownedList(ctx, "Tournament", {}, "-created_date", 50) };
    case "tournaments/run": {
      const models = (b.models || []).filter((m) => ctx.models.tournament.includes(m)).slice(0, 4);
      if (models.length < 2) throw new ApiError(400, "Bitte mindestens zwei Modelle wählen.");
      const promptText = str(b.prompt, 4000);
      if (!promptText) throw new ApiError(400, "Prompt fehlt.");
      const units = unitCost(ctx, "chat:standard") * models.length;
      const d = await checkLimit(ctx, "tournament", units);
      const results = await Promise.all(models.map(async (model) => {
        const t0 = Date.now();
        try {
          const { message, usage } = await complete(ctx.base44, { model, messages: [{ role: "user", content: promptText }], maxTokens: 3000 });
          return { model, response: message.content, ms: Date.now() - t0, tokens: usage?.total_tokens || 0 };
        } catch (e) {
          return { model, response: `Fehler: ${e.message}`, ms: Date.now() - t0, tokens: 0, error: true };
        }
      }));
      await record(ctx, "tournament", units, { ref: "turnier" }, d);
      // Reihenfolge mischen, damit blind abgestimmt werden kann
      const shuffled = results.map((r) => ({ ...r, key: randomCode(4) })).sort(() => Math.random() - 0.5);
      const t = await sr.entities.Tournament.create({ task: str(b.task, 120) || clip(promptText, 60), prompt: promptText, models, results: shuffled, status: "open", owner_id: uid });
      return { tournament: { ...t, results: t.results.map(({ model, ...r }) => r) } };
    }
    case "tournaments/vote": {
      const t = await getOwned(ctx, "Tournament", str(b.id, 40));
      if (t.status === "voted") throw new ApiError(409, "Bereits abgestimmt.");
      const winner = t.results.find((r) => r.key === b.key);
      if (!winner) throw new ApiError(400, "Antwort nicht gefunden.");
      const rating = async (m) => (await firstWhere(sr.entities.ModelRating, { model: m })) || sr.entities.ModelRating.create({ model: m, elo: 1000, wins: 0, losses: 0 });
      const w = await rating(winner.model);
      for (const r of t.results.filter((x) => x.model !== winner.model && !x.error)) {
        const l = await rating(r.model);
        const exp = 1 / (1 + Math.pow(10, ((l.elo || 1000) - (w.elo || 1000)) / 400));
        w.elo = Math.round((w.elo || 1000) + 32 * (1 - exp));
        w.wins = (w.wins || 0) + 1;
        await sr.entities.ModelRating.update(l.id, { elo: Math.round((l.elo || 1000) - 32 * (1 - exp)), losses: (l.losses || 0) + 1 });
      }
      await sr.entities.ModelRating.update(w.id, { elo: w.elo, wins: w.wins });
      return { tournament: await sr.entities.Tournament.update(t.id, { status: "voted", voted_model: winner.model }) };
    }
    case "ratings":
      return { items: pageItems(await sr.entities.ModelRating.filter({}, { sort: "-elo", limit: 50 })) };

    // ---------------- Apps ----------------
    case "apps/list": {
      const items = await ownedList(ctx, "UserApp", {}, "-updated_date", 100);
      return { items: items.map((x) => ({ ...x, public_url: `${origin}/api/public/app/${x.slug}` })) };
    }
    case "apps/update": {
      const app = await getOwned(ctx, "UserApp", str(b.id, 40));
      const patch = {};
      if ("title" in b) patch.title = str(b.title, 80);
      if ("description" in b) patch.description = str(b.description, 400);
      if ("is_published" in b) patch.is_published = bool(b.is_published);
      return { app: await sr.entities.UserApp.update(app.id, patch) };
    }
    case "apps/delete": { const x = await getOwned(ctx, "UserApp", str(b.id, 40)); await sr.entities.UserApp.delete(x.id); return { ok: true }; }
    case "apps/edit": {
      const app = await getOwned(ctx, "UserApp", str(b.id, 40));
      const units = unitCost(ctx, "app_edit");
      const d = await checkLimit(ctx, "app_edit", units);
      const html = await (await fetch(app.html_url)).text();
      const { message } = await complete(ctx.base44, {
        model: ctx.models.pro,
        messages: [
          { role: "system", content: "Du änderst eine bestehende Web-App (eine HTML-Datei). Setze nur den Wunsch um, behalte alles andere bei. Keine CDNs, alles inline. Gib NUR das vollständige neue HTML-Dokument in einem ```html-Block zurück." },
          { role: "user", content: `Wunsch: ${str(b.instruction, 3000)}\n\nAktuelles HTML:\n\`\`\`html\n${clip(html, 120000)}\n\`\`\`` },
        ],
        maxTokens: 32000,
      });
      const m = (message.content || "").match(/```html\s*([\s\S]*?)```/i);
      const next = m ? m[1].trim() : message.content;
      if (!/<html|<!doctype/i.test(next || "")) throw new ApiError(502, "Die KI hat kein gültiges HTML geliefert. Bitte formuliere den Wunsch anders.");
      const html_url = await uploadPublic(sr, `${app.slug}-v${(app.version || 1) + 1}.html`, next, "text/html");
      await record(ctx, "app_edit", units, { ref: app.id }, d);
      return { app: await sr.entities.UserApp.update(app.id, { html_url, version: (app.version || 1) + 1 }) };
    }

    // ---------------- Präsentationen ----------------
    case "presentations/list":
      return { items: LIST_FIELDS(await ownedList(ctx, "Presentation", {}, "-updated_date", 100), ["id", "title", "topic", "status", "task_id", "updated_date", "slides"]).map((p) => ({ ...p, slide_count: (p.slides || []).length, cover: p.slides?.[0]?.html || null, slides: undefined })) };
    case "presentations/get":
      return { presentation: await getOwned(ctx, "Presentation", str(b.id, 40)) };
    case "presentations/delete": { const p = await getOwned(ctx, "Presentation", str(b.id, 40)); await sr.entities.Presentation.delete(p.id); return { ok: true }; }
    case "presentations/slide": {
      const p = await getOwned(ctx, "Presentation", str(b.id, 40));
      const i = int(b.index, 0, 0, (p.slides || []).length - 1);
      const modes = { layout: "Verändere das Layout deutlich, behalte Inhalt und Design-Sprache.", shorter: "Kürze den Text deutlich.", visual: "Mehr visuelle Elemente (Formen, SVG-Diagramme).", formal: "Professioneller und formeller.", simple: "Einfacher und verständlicher.", detail: "Mehr Details und Erklärungen.", custom: str(b.instruction, 2000) };
      const units = unitCost(ctx, "slide_edit");
      const d = await checkLimit(ctx, "slide_edit", units);
      const { message } = await complete(ctx.base44, {
        model: ctx.models.pro,
        messages: [
          { role: "system", content: "Du überarbeitest eine einzelne Folie (HTML-Fragment 1280×720). Behalte Farben, Schriften und Stil der Präsentation exakt bei. Gib NUR das neue Fragment in einem ```html-Block zurück." },
          { role: "user", content: `Auftrag: ${modes[b.mode] || modes.layout}\n\nErste Folie (Design-Vorlage):\n${clip(p.slides[0]?.html, 20000)}\n\nZu ändernde Folie ${i + 1}:\n${clip(p.slides[i]?.html, 30000)}` },
        ],
        maxTokens: 12000,
      });
      const m = (message.content || "").match(/```html\s*([\s\S]*?)```/i);
      const html = m ? m[1].trim() : message.content;
      if (!/class=["']slide/.test(html || "")) throw new ApiError(502, "Die Folie konnte nicht erzeugt werden.");
      const slides = [...p.slides];
      slides[i] = { ...slides[i], html };
      await record(ctx, "slide_edit", units, { ref: p.id }, d);
      return { presentation: await sr.entities.Presentation.update(p.id, { slides }) };
    }

    // ---------------- Agent ----------------
    case "agent/list": {
      const items = await ownedList(ctx, "AgentTask", b.status ? { status: b.status } : {}, "-updated_date", 100);
      return { items: items.map((t) => publicTask(t)) };
    }
    case "agent/create": {
      if (b.model) assertAgentModel(ctx, str(b.model, 60));
      const task = await createAgentTask(ctx, { goal: b.goal, title: b.title || (await quick(ctx.base44, ctx.models.fast, "Formuliere einen kurzen deutschen Titel (höchstens 6 Wörter) für diese Aufgabe. Nur den Titel ausgeben.", str(b.goal, 2000), 30)) || clip(b.goal, 60), kind: b.kind, model: b.model ? str(b.model, 60) : null, maxSteps: b.max_steps });
      return { task: publicTask(task) };
    }
    case "agent/get": {
      const task = await getOwned(ctx, "AgentTask", str(b.id, 40));
      const since = int(b.since_seq, 0, 0, Number.MAX_SAFE_INTEGER);
      const events = pageItems(await sr.entities.AgentEvent.filter({ task_id: task.id, seq: { $gt: since } }, { sort: "seq", limit: 200 }));
      const files = pageItems(await sr.entities.AgentFile.filter({ task_id: task.id }, { sort: "path", limit: 200 })).map((f) => ({ id: f.id, path: f.path, size: f.size, mime: f.mime, version: f.version, url: f.url || null, updated_date: f.updated_date }));
      return { task: publicTask(task), events, files };
    }
    case "agent/file": {
      const task = await getOwned(ctx, "AgentTask", str(b.task_id, 40));
      const f = await firstWhere(sr.entities.AgentFile, { task_id: task.id, path: str(b.path, 200) });
      if (!f) throw new ApiError(404, "Datei nicht gefunden.");
      return { file: f };
    }
    case "agent/run": {
      const task = await getOwned(ctx, "AgentTask", str(b.id, 40));
      const encoder = new TextEncoder();
      const { readable, writable } = new TransformStream();
      const writer = writable.getWriter();
      const send = (event, data) => writer.write(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)).catch(() => {});
      const work = (async () => {
        try {
          const r = await runTask(ctx.base44, task.id, { budgetMs: int(b.budget_ms, 80000, 10000, 110000), maxIterations: 20, origin, onEvent: (ev) => send("event", ev) });
          send("done", r);
        } catch (e) {
          send("error", { error: e.message });
        }
        try { await writer.close(); } catch { /* zu */ }
      })();
      waitUntil(work);
      return new Response(readable, { headers: { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform" } });
    }
    case "agent/models": {
      const usage = await usageSummary(ctx);
      return {
        models: AGENT_MODELS.map((m) => ({ ...m, units: unitCost(ctx, `agent:${m.id}`), allowed: !m.pro || ctx.unlimited || !!ctx.limits.pro_model })),
        default: ctx.models.agent,
        units: { day: usage.units_day, week: usage.units_week, label: UNIT.label },
      };
    }
    case "agent/message":
      return agentControl(ctx, str(b.id, 40), "message", b);
    case "agent/set_model":
      return agentControl(ctx, str(b.id, 40), "set_model", b);
    case "agent/pause":
    case "agent/resume":
    case "agent/stop":
    case "agent/delete":
      return agentControl(ctx, str(b.id, 40), a.split("/")[1], b);

    // ---------------- Suche ----------------
    case "search": {
      const q = str(b.q, 100).trim();
      if (q.length < 2) return { results: [] };
      const rx = { $regex: q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" };
      const kinds = b.kinds ? String(b.kinds).split(",") : ["chat", "note", "media", "file", "agent", "doc", "presentation"];
      const results = [];
      const add = (kind, items, map) => { for (const x of items) results.push({ kind, ...map(x) }); };
      const tasks = [];
      if (kinds.includes("chat")) tasks.push(sr.entities.Chat.filter({ owner_id: uid, $or: [{ title: rx }, { summary: rx }, { last_preview: rx }, { tags: rx }] }, { sort: "-updated_date", limit: 20 }).then((p) => add("chat", pageItems(p), (c) => ({ id: c.id, title: c.title, snippet: c.summary || c.last_preview, date: c.updated_date }))).catch(() => {}));
      if (kinds.includes("note")) tasks.push(sr.entities.Note.filter({ owner_id: uid, $or: [{ title: rx }, { body: rx }] }, { limit: 20 }).then((p) => add("note", pageItems(p), (n) => ({ id: n.id, title: n.title, snippet: clip(n.body, 140), date: n.updated_date }))).catch(() => {}));
      if (kinds.includes("media")) tasks.push(sr.entities.Media.filter({ owner_id: uid, $or: [{ title: rx }, { prompt: rx }] }, { limit: 20 }).then((p) => add("media", pageItems(p), (m) => ({ id: m.id, title: m.title, snippet: m.kind, url: m.url, media_kind: m.kind, date: m.created_date }))).catch(() => {}));
      if (kinds.includes("file")) tasks.push(sr.entities.CloudFile.filter({ owner_id: uid, name: rx }, { limit: 20 }).then((p) => add("file", pageItems(p), (f) => ({ id: f.id, title: f.name, snippet: f.mime, date: f.created_date }))).catch(() => {}));
      if (kinds.includes("agent")) tasks.push(sr.entities.AgentTask.filter({ owner_id: uid, $or: [{ title: rx }, { goal: rx }, { result: rx }] }, { limit: 20 }).then((p) => add("agent", pageItems(p), (t) => ({ id: t.id, title: t.title, snippet: clip(t.result || t.goal, 140), date: t.updated_date, status: t.status }))).catch(() => {}));
      if (kinds.includes("doc")) tasks.push(sr.entities.LivingDoc.filter({ owner_id: uid, $or: [{ title: rx }, { content: rx }] }, { limit: 10 }).then((p) => add("doc", pageItems(p), (d) => ({ id: d.id, title: d.title, snippet: clip(d.content, 140), date: d.updated_date }))).catch(() => {}));
      if (kinds.includes("presentation")) tasks.push(sr.entities.Presentation.filter({ owner_id: uid, $or: [{ title: rx }, { topic: rx }] }, { limit: 10 }).then((p) => add("presentation", pageItems(p), (x) => ({ id: x.id, title: x.title, snippet: clip(x.topic, 140), date: x.updated_date }))).catch(() => {}));
      await Promise.all(tasks);
      results.sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));
      return { results: results.slice(0, 80) };
    }

    // ---------------- Melden ----------------
    case "report":
      await sr.entities.Report.create({ kind: str(b.kind, 40), ref_id: str(b.ref_id, 60), reason: str(b.reason, 1000), reporter_id: uid, status: "open" });
      return { ok: true };

    // ---------------- Einheiten und Modellstufen ----------------
    case "units/costs":
      return { ...costTable(ctx), usage: await usageSummary(ctx) };
    case "tiers":
      return { tiers: tierList(ctx), default: defaultTier(ctx) };

    // ---------------- Kurzbefehle: Frag StrawMind ----------------
    case "ask": {
      const question = str(b.question || b.text, 4000).trim();
      if (!question) throw new ApiError(400, "Die Frage fehlt.", "empty");
      if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst in der App der Nutzung der KI-Dienste zu.", "consent");
      const tier = resolveTier(ctx, b.tier);
      const d = await checkLimit(ctx, "ask", tier.cost);
      const today = new Date().toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Berlin" });
      const { message } = await complete(ctx.base44, {
        model: tier.model,
        messages: [
          { role: "system", content: `Du bist StrawMind und antwortest über einen Kurzbefehl (Siri oder Kurzbefehle-App). Antworte auf Deutsch, direkt und kurz – höchstens vier Sätze, außer die Frage verlangt mehr. Keine Tabellen, keine Überschriften, kaum Markdown, weil die Antwort vorgelesen oder als Mitteilung gezeigt wird. Heute ist ${today}.` },
          { role: "user", content: question },
        ],
        maxTokens: 1500,
      });
      const answer = (message.content || "").trim() || "Dazu habe ich gerade keine Antwort.";
      await record(ctx, "ask", tier.cost, { model: tier.model, ref: "kurzbefehl" }, d);
      if (b.save !== false) {
        try {
          let chat = await firstWhere(sr.entities.Chat, { owner_id: uid, title: "Kurzbefehle" });
          const now = nowIso();
          const msgs = [
            { id: `m_${randomCode(10)}`, role: "user", text: question, created: now, mode: "auto" },
            { id: `m_${randomCode(10)}`, role: "assistant", text: answer, created: now, mode: "auto", tier: tier.id, tier_label: tier.label, units: tier.cost },
          ];
          if (chat) await sr.entities.Chat.update(chat.id, { messages: [...(chat.messages || []), ...msgs].slice(-200), last_preview: clip(answer, 140) });
          else await sr.entities.Chat.create({ title: "Kurzbefehle", owner_id: uid, project_id: "", mode: "auto", messages: msgs, last_preview: clip(answer, 140) });
        } catch { /* Verlauf ist optional */ }
      }
      return { answer, tier: tier.id, tier_label: tier.label, units: tier.cost };
    }

    // ---------------- WidgetGen ----------------
    case "widgets/list": {
      const items = await ownedList(ctx, "UserWidget", {}, "-updated_date", 200);
      return { items, limit: ctx.unlimited ? null : Number(ctx.limits.widgets || 0) };
    }
    case "widgets/save": {
      const families = ["small", "medium", "large", "extraLarge", "rectangular", "circular", "inline"];
      const data = {
        name: str(b.name, 60).trim() || "Mein Widget",
        family: families.includes(b.family) ? b.family : "small",
        spec: typeof b.spec === "string" ? str(b.spec, 300000) : JSON.stringify(b.spec || {}).slice(0, 300000),
      };
      if (b.id) {
        await getOwned(ctx, "UserWidget", str(b.id, 40));
        return { widget: await sr.entities.UserWidget.update(str(b.id, 40), data) };
      }
      if (!ctx.unlimited) {
        const limit = Number(ctx.limits.widgets || 0);
        const count = pageItems(await sr.entities.UserWidget.filter({ owner_id: uid }, { limit: 500 })).length;
        if (count >= limit) {
          throw new ApiError(429, `Im ${ctx.limits.label}-Plan kannst du ${limit} eigene${limit === 1 ? "s Widget" : " Widgets"} anlegen. Lösche eins oder wechsle den Plan.`, "limit", { scope: "widgets", limit, used: count });
        }
      }
      return { widget: await sr.entities.UserWidget.create({ ...data, owner_id: uid }) };
    }
    case "widgets/delete": {
      const w = await getOwned(ctx, "UserWidget", str(b.id, 40));
      await sr.entities.UserWidget.delete(w.id);
      return { ok: true };
    }
    case "widgets/create_ai": {
      // Apps-Tab: Widget aus einer Beschreibung bauen (oder ein bestehendes überarbeiten).
      const prompt = str(b.prompt, 3000).trim();
      if (!prompt) throw new ApiError(400, "Beschreibe, wie dein Widget aussehen soll.", "empty");
      if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
      let current = null;
      if (b.id) {
        const w = await getOwned(ctx, "UserWidget", str(b.id, 40));
        try { current = JSON.parse(w.spec || "{}"); } catch { current = {}; }
        current.name = current.name || w.name;
        current.family = current.family || w.family;
      }
      const units = unitCost(ctx, "widget_html");
      const d = await checkLimit(ctx, "widget_html", units);
      const family = WIDGET_SIZES[b.family] ? b.family : (current?.family || "small");
      const spec = await designWidget(ctx, { prompt, family, current });
      const saved = await saveWidget(ctx, spec, b.id ? str(b.id, 40) : null);
      await record(ctx, "widget_html", units, { ref: saved.id }, d);
      return { widget: saved, units };
    }
    case "widgets/generate_html": {
      const sizes = { small: [170, 170], medium: [364, 170], large: [364, 382], rectangular: [172, 76], circular: [76, 76], inline: [234, 26] };
      const family = sizes[b.family] ? b.family : "small";
      const [w, h] = sizes[family];
      const wish = str(b.prompt, 3000).trim();
      if (!wish) throw new ApiError(400, "Beschreibe, wie das Widget aussehen soll.", "empty");
      if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
      const units = unitCost(ctx, "widget_html");
      const d = await checkLimit(ctx, "widget_html", units);
      const lock = ["rectangular", "circular", "inline"].includes(family);
      const { message } = await complete(ctx.base44, {
        model: resolveTier(ctx, "standard").model,
        messages: [
          { role: "system", content: `Du gestaltest ein iPhone-Widget als eine einzige HTML-Datei. Größe exakt ${w}×${h} CSS-Pixel: html und body mit margin 0, fester Breite und Höhe, overflow hidden. Alles inline (CSS, SVG), keine externen Dateien, keine Web-Schriften, kein JavaScript – das HTML wird als Bild gerendert. Schrift: -apple-system, system-ui. ${lock ? "Es ist ein Sperrbildschirm-Widget: einfarbig weiß auf transparentem Hintergrund, kräftige Formen, sehr wenig Text." : "Gestalte modern und hochwertig, gut lesbar, mit Abstand zum Rand (mindestens 12 px)."} Uhrzeit und Akkustand NICHT ins HTML schreiben – die legt WidgetGen live darüber. Erlaubte Platzhalter, die beim Rendern ersetzt werden: {{date}} (z. B. 3. Dezember), {{weekday}} (z. B. Donnerstag), {{name}} (Vorname). Gib NUR das vollständige HTML in einem \`\`\`html-Block zurück.` },
          { role: "user", content: `Wunsch: ${wish}${b.current_html ? `\n\nBisheriges HTML (überarbeiten statt neu):\n\`\`\`html\n${clip(str(b.current_html, 40000), 40000)}\n\`\`\`` : ""}` },
        ],
        maxTokens: 8000,
      });
      const m = (message.content || "").match(/```html\s*([\s\S]*?)```/i);
      const html = (m ? m[1] : message.content || "").trim();
      if (!/<(html|body|div|svg|style)/i.test(html)) throw new ApiError(502, "Die KI hat kein gültiges HTML geliefert. Bitte formuliere den Wunsch anders.", "ai");
      await record(ctx, "widget_html", units, { ref: family }, d);
      return { html, units };
    }
    case "widgets/image": {
      const prompt = str(b.prompt, 2000).trim();
      if (!prompt) throw new ApiError(400, "Beschreibe das Bild.", "empty");
      if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst der Nutzung der KI-Dienste zu.", "consent");
      const ratio = ["1:1", "16:9", "9:16"].includes(b.aspect_ratio) ? b.aspect_ratio : "1:1";
      const units = unitCost(ctx, "image");
      const d = await checkLimit(ctx, "image", units);
      const res = await sr.integrations.Core.GenerateImage({ prompt: `${prompt}. Aspect ratio ${ratio}. Clean composition that works as a phone widget background.` });
      await record(ctx, "image", units, { ref: "widget" }, d);
      return { url: res.url, units };
    }

    // ---------------- Kurzbefehl: Bild erstellen ----------------
    case "image/create": {
      const prompt = str(b.prompt, 2000).trim();
      if (!prompt) throw new ApiError(400, "Beschreibe das Bild.", "empty");
      if (!ctx.user.ai_consent_at) throw new ApiError(412, "Bitte stimme zuerst in der App der Nutzung der KI-Dienste zu.", "consent");
      if (ctx.user.kids_mode && /blut|waffe|gewalt|nackt|horror/i.test(prompt)) throw new ApiError(403, "Dieses Bild passt nicht in den Kindermodus.", "kids");
      const ratio = ["1:1", "16:9", "9:16", "4:3", "3:4"].includes(b.aspect_ratio) ? b.aspect_ratio : "1:1";
      const units = unitCost(ctx, "image");
      const d = await checkLimit(ctx, "image", units);
      const res = await sr.integrations.Core.GenerateImage({ prompt: `${prompt}. Aspect ratio ${ratio}.` });
      await record(ctx, "image", units, { ref: "kurzbefehl" }, d);
      const media = await sr.entities.Media.create({ kind: "image", owner_id: uid, title: clip(prompt, 60), prompt, url: res.url, mime: "image/png", meta: { aspect_ratio: ratio, source: "kurzbefehl" } }).catch(() => null);
      return { url: res.url, media_id: media?.id || null, units };
    }

    // ---------------- StrawSound: Musik (Google Lyria über das Base44-KI-Gateway) ----------------
    case "music/options": {
      const allowed = ctx.unlimited || !!ctx.limits.music;
      return { allowed, units: unitCost(ctx, "music"), max_seconds: allowed ? maxMusicSeconds(ctx) : 0, styles: MUSIC_STYLES, moods: MUSIC_MOODS, kids: !!ctx.user.kids_mode };
    }
    case "music/create": {
      const r = await startMusic(ctx, b, (work) => { try { waitUntil(work); } catch { /* lokal */ } });
      return { item: r.media, units: r.units };
    }
    case "music/status": {
      const m = await getOwned(ctx, "Media", str(b.id, 40));
      return { item: await expireMusic(ctx, m) };
    }
    case "music/list": {
      const items = await ownedList(ctx, "Media", { kind: "music" }, "-created_date", int(b.limit, 60, 1, 200));
      return { items: await Promise.all(items.map((m) => expireMusic(ctx, m))) };
    }

    // ---------------- KI-Helfer in den Apps ----------------
    case "apps/assist_tasks":
      return { tasks: ASSIST_TASKS, units: unitCost(ctx, "assist") };
    case "apps/assist":
      return await runAssist(ctx, b);

    default:
      throw new ApiError(404, `Unbekannte Aktion: ${a}`, "unknown_action");
  }
}
