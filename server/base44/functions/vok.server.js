// better/vok Backend: gemeinsame Logik fuer redeem / sync / board und die Admin-Funktionen.
// Nur serverseitig (*.server.js). Alle Entity-Zugriffe laufen mit Service-Rechten, die Entities
// selbst sind per RLS fuer App-Nutzer gesperrt (nur Admin).

export const DEBUG = false;

export const ICON_IDS = ["super", "max", "streak30", "streak100", "streak200", "streak365"];
export const PLANS = ["none", "super", "max"];
export const CODE_ALPHABET = "abcdefghijklmnopqrstuvwxyz123456789"; // 35 Zeichen, ohne 0
export const MAX_XP = 10_000_000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store",
};

export const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS },
  });

export const optionsResponse = () => new Response(null, { status: 204, headers: CORS });

// Gemeinsamer Handler: POST, JSON rein/raus, immer HTTP 200 mit ok:true/false (ausser Serverfehler).
export async function handleJson(request, context, fn) {
  let body;
  try {
    const text = await request.text();
    if (text.length > 20000) return json({ ok: false, error: "bad_request" });
    body = JSON.parse(text);
  } catch {
    return json({ ok: false, error: "bad_request" });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return json({ ok: false, error: "bad_request" });
  try {
    const db = context.getBase44().asServiceRole.entities;
    const result = await fn(db, body);
    return json(result);
  } catch (err) {
    return json(DEBUG ? { ok: false, error: "server", detail: String(err?.message || err) } : { ok: false, error: "server" }, 500);
  }
}

// ---------- Hilfen ----------

export const normalizeCode = (raw) =>
  String(raw ?? "")
    .toLowerCase()
    .replace(/[\s-]+/g, "");

export const isValidCode = (c) => /^[a-z1-9]{16}$/.test(c);

export const cleanDeviceId = (raw) => {
  const s = typeof raw === "string" ? raw.trim() : "";
  return /^[A-Za-z0-9._:-]{6,100}$/.test(s) ? s : null;
};

const clampInt = (v) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  return Math.min(MAX_XP, Math.max(0, Math.floor(n)));
};

const cleanText = (v, max) =>
  Array.from(
    Array.from(String(v ?? ""))
      .filter((ch) => ch.codePointAt(0) >= 32 && ch.codePointAt(0) !== 127)
      .join("")
      .trim(),
  )
    .slice(0, max)
    .join("")
    .trim();

// Aktuelle Schluessel in Europe/Berlin: Monat "2026-12", ISO-Woche "2026-W50".
export function berlinKeys(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const get = (t) => Number(parts.find((p) => p.type === t).value);
  const y = get("year");
  const m = get("month");
  const d = get("day");
  const date = new Date(Date.UTC(y, m - 1, d));
  const dayNum = (date.getUTCDay() + 6) % 7; // Mo=0
  const thursday = new Date(date.getTime() + (3 - dayNum) * 86400000);
  const isoYear = thursday.getUTCFullYear();
  const week1 = new Date(Date.UTC(isoYear, 0, 4));
  const week =
    1 + Math.round(((thursday - week1) / 86400000 - 3 + ((week1.getUTCDay() + 6) % 7)) / 7);
  return {
    monthKey: `${y}-${String(m).padStart(2, "0")}`,
    weekKey: `${isoYear}-W${String(week).padStart(2, "0")}`,
  };
}

// ---------- redeem ----------

async function findCode(db, code) {
  const rows = await db.Code.filter({ code }, "created_date", 5);
  return rows[0] || null;
}

export async function redeem(db, body) {
  const deviceId = cleanDeviceId(body.deviceId);
  const code = normalizeCode(body.code);
  if (!deviceId) return { ok: false, error: "bad_request" };
  if (!isValidCode(code)) return { ok: false, error: "invalid" };

  for (let attempt = 0; attempt < 6; attempt++) {
    const row = await findCode(db, code);
    if (!row || row.active === false) return { ok: false, error: "invalid" };
    if (row.expiresAt && new Date(row.expiresAt).getTime() < Date.now()) return { ok: false, error: "expired" };

    const mine = await db.Redemption.filter({ code, deviceId }, "created_date", 1);
    if (mine.length > 0) return { ok: false, error: "already" };

    const used = Number(row.redemptions) || 0;
    const max = Number.isFinite(Number(row.maxRedemptions)) ? Number(row.maxRedemptions) : 1;
    if (used >= max) return { ok: false, error: "used" };

    // Atomar: nur eine einzige Einloesung kann redemptions von `used` auf `used + 1` setzen
    // (Bedingungen werden beim Schreiben erneut geprueft, weil die Abfrage eine einzelne id nennt).
    const res = await db.Code.updateMany(
      { id: row.id, redemptions: used, active: true },
      { $set: { redemptions: used + 1 } },
    );
    if (!res || res.updated !== 1) continue; // jemand war schneller: neu lesen und pruefen

    const created = await db.Redemption.create({ code, deviceId, redeemedAt: new Date().toISOString() });

    // Doppelklick desselben Geraets: nur die aelteste Einloesung zaehlt.
    const all = await db.Redemption.filter({ code, deviceId }, "created_date", 5);
    if (all.length > 1 && all[0].id !== created.id) {
      await db.Redemption.delete(created.id);
      await db.Code.updateMany({ id: row.id }, { $inc: { redemptions: -1 } });
      return { ok: false, error: "already" };
    }

    const plan = PLANS.includes(row.plan) ? row.plan : "none";
    const planDays = Math.max(0, Math.floor(Number(row.planDays) || 0));
    const planUntil = plan !== "none" && planDays > 0 ? new Date(Date.now() + planDays * 86400000).toISOString() : null;
    return {
      ok: true,
      reward: {
        gems: Number(row.gems) || 0,
        pilze: Number(row.pilze) || 0,
        iconId: ICON_IDS.includes(row.iconId) ? row.iconId : "",
        plan,
        planDays: plan === "none" ? 0 : planDays,
        planUntil,
      },
    };
  }
  return { ok: false, error: "busy" };
}

// ---------- sync ----------

export async function sync(db, body) {
  const deviceId = cleanDeviceId(body.deviceId);
  if (!deviceId) return { ok: false, error: "bad_request" };

  const rows = await db.Device.filter({ deviceId }, "created_date", 10);

  if (body.delete === true) {
    for (const r of rows) await db.Device.delete(r.id);
    return { ok: true };
  }

  const name = cleanText(body.name, 24) || "Igel";
  const avatar = cleanText(body.avatar, 40);
  const totalXp = clampInt(body.totalXp);
  const monthXp = clampInt(body.monthXp);
  const weekXp = clampInt(body.weekXp);
  const monthKey = typeof body.monthKey === "string" && /^\d{4}-\d{2}$/.test(body.monthKey) ? body.monthKey : null;
  const weekKey = typeof body.weekKey === "string" && /^\d{4}-W\d{2}$/.test(body.weekKey) ? body.weekKey : null;
  const now = new Date().toISOString();

  const old = rows[0];
  const data = { deviceId, name, avatar, lastSeen: now };

  if (!old) {
    data.totalXp = totalXp;
    data.monthXp = monthKey ? monthXp : 0;
    data.monthKey = monthKey || "";
    data.weekXp = weekKey ? weekXp : 0;
    data.weekKey = weekKey || "";
    const created = await db.Device.create(data);
    // Parallele Erstsyncs: nur die aelteste Zeile behalten.
    const again = await db.Device.filter({ deviceId }, "created_date", 10);
    if (again.length > 1) {
      for (const r of again) if (r.id !== again[0].id) await db.Device.delete(r.id);
      if (again[0].id !== created.id) return { ok: true };
    }
    return { ok: true };
  }

  data.totalXp = Math.max(Number(old.totalXp) || 0, totalXp);
  if (monthKey) {
    if (old.monthKey === monthKey) data.monthXp = Math.max(Number(old.monthXp) || 0, monthXp);
    else {
      data.monthXp = monthXp;
      data.monthKey = monthKey;
    }
  }
  if (weekKey) {
    if (old.weekKey === weekKey) data.weekXp = Math.max(Number(old.weekXp) || 0, weekXp);
    else {
      data.weekXp = weekXp;
      data.weekKey = weekKey;
    }
  }
  await db.Device.update(old.id, data);
  for (const r of rows.slice(1)) await db.Device.delete(r.id); // Dubletten aufraeumen
  return { ok: true };
}

// ---------- board ----------

const frameFor = (rank, n) => {
  if (n > 10 && rank > n - 5) return null;
  if (rank === 1) return "diamond";
  if (rank === 2) return "sapphire";
  if (rank === 3) return "emerald";
  return "gold";
};

async function fetchAll(db, query, sort) {
  const out = [];
  let cursor;
  for (let i = 0; i < 30; i++) {
    const page = await db.Device.filter(query, { sort, limit: 1000, ...(cursor ? { cursor } : {}) });
    out.push(...(page.items || []));
    if (!page.has_more || !page.next_cursor) break;
    cursor = page.next_cursor;
  }
  return out;
}

export async function board(db, body) {
  const scope = body.scope;
  if (!["all", "month", "week"].includes(scope)) return { ok: false, error: "bad_request" };
  const deviceId = cleanDeviceId(body.deviceId);
  const keys = berlinKeys();

  let query;
  let xpField;
  if (scope === "all") {
    xpField = "totalXp";
    query = { totalXp: { $gt: 0 } };
  } else if (scope === "month") {
    xpField = "monthXp";
    query = { monthKey: keys.monthKey, monthXp: { $gt: 0 } };
  } else {
    xpField = "weekXp";
    query = { weekKey: keys.weekKey, weekXp: { $gt: 0 } };
  }

  const rows = await fetchAll(db, query, "-" + xpField);
  const time = (r) => new Date(r.lastSeen || r.created_date || 0).getTime() || 0;
  rows.sort(
    (a, b) =>
      (Number(b[xpField]) || 0) - (Number(a[xpField]) || 0) ||
      time(a) - time(b) ||
      (new Date(a.created_date).getTime() || 0) - (new Date(b.created_date).getTime() || 0),
  );

  const n = rows.length;
  let me = null;
  const entries = [];
  rows.forEach((r, i) => {
    const rank = i + 1;
    const xp = Number(r[xpField]) || 0;
    const frame = frameFor(rank, n);
    const isMe = deviceId !== null && r.deviceId === deviceId;
    if (isMe) me = { rank, xp, frame };
    if (rank <= 100) entries.push({ rank, name: r.name || "Igel", avatar: r.avatar || "", xp, frame, me: isMe });
  });
  return { ok: true, total: n, entries, me };
}

// ---------- Codes erzeugen (Admin) ----------

export function randomCode() {
  // Rejection Sampling, damit alle 35 Zeichen gleich wahrscheinlich sind (256 = 7*35 + 11).
  const out = [];
  const buf = new Uint8Array(64);
  while (out.length < 16) {
    crypto.getRandomValues(buf);
    for (const b of buf) {
      if (b < 245 && out.length < 16) out.push(CODE_ALPHABET[b % 35]);
    }
  }
  return out.join("");
}

export const formatCode = (c) => c.match(/.{1,4}/g).join("-");
