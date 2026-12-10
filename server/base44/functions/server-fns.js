import { createServerFn } from "@tanstack/react-start";
import { setResponseStatus } from "@tanstack/react-start/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";
import { ICON_IDS, formatCode, randomCode } from "@/lib/vok.server";

// Nur der App-Besitzer (Rolle "admin") darf die Admin-Funktionen nutzen.
const requireAdmin = (context) => {
  if (context.user?.role !== "admin") {
    setResponseStatus(403);
    throw Object.assign(new Error("Forbidden"), { status: 403, code: "FORBIDDEN" });
  }
};

const dbOf = (context) => context.getBase44().asServiceRole.entities;

export const adminListCodes = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const db = dbOf(context);
    const rows = await db.Code.filter({}, { sort: "-created_date", limit: 500 });
    const items = rows.items || rows;
    const codes = items.map((c) => ({
      id: c.id,
      code: formatCode(c.code),
      gems: c.gems || 0,
      pilze: c.pilze || 0,
      iconId: c.iconId || "",
      plan: c.plan || "none",
      planDays: c.planDays || 0,
      maxRedemptions: c.maxRedemptions ?? 1,
      redemptions: c.redemptions || 0,
      expiresAt: c.expiresAt || null,
      note: c.note || "",
      active: c.active !== false,
      created: c.created_date,
    }));
    const deviceCount = await db.Device.count({});
    return { codes, deviceCount };
  });

export const adminCreateCodes = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      count: z.number().int().min(1).max(200),
      gems: z.number().int().min(0).max(1_000_000),
      pilze: z.number().int().min(0).max(1_000_000),
      iconId: z.enum(["", ...ICON_IDS]),
      plan: z.enum(["none", "super", "max"]),
      planDays: z.number().int().min(0).max(36500),
      maxRedemptions: z.number().int().min(1).max(1_000_000),
      expiresAt: z.string().max(40).nullable(),
      note: z.string().max(200),
    }),
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const db = dbOf(context);
    const records = [];
    const seen = new Set();
    while (records.length < data.count) {
      const code = randomCode();
      if (seen.has(code)) continue;
      const existing = await db.Code.filter({ code }, "created_date", 1);
      if (existing.length > 0) continue;
      seen.add(code);
      records.push({
        code,
        gems: data.gems,
        pilze: data.pilze,
        iconId: data.iconId,
        plan: data.plan,
        planDays: data.plan === "none" ? 0 : data.planDays,
        maxRedemptions: data.maxRedemptions,
        redemptions: 0,
        ...(data.expiresAt ? { expiresAt: new Date(data.expiresAt).toISOString() } : {}),
        note: data.note,
        active: true,
      });
    }
    for (let i = 0; i < records.length; i += 100) await db.Code.bulkCreate(records.slice(i, i + 100));
    return { codes: records.map((r) => formatCode(r.code)) };
  });

export const adminSetActive = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ id: z.string().min(1).max(64), active: z.boolean() }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    await dbOf(context).Code.update(data.id, { active: data.active });
    return { ok: true };
  });
