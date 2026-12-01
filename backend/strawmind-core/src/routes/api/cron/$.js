// Geplante Arbeiten, aufgerufen von den Workflows (laufen als Admin). Nur Admins dürfen sie auslösen.
import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { agentsTick, agentRunOne, hourly, sleepInfo, docsTick, maintenance, selfTest } from "@/lib/server/cron.server";
import { errorResponse } from "@/lib/server/util.server";
import { apiSelfTest } from "@/lib/server/apitest.server";

async function handle({ request, params, context }) {
  if (context.user?.role !== "admin") return Response.json({ error: "Nur für Admins." }, { status: 403 });
  try {
    const base44 = context.getBase44();
    const url = new URL(request.url);
    const origin = `https://${request.headers.get("x-forwarded-host") || url.host}`;
    const body = request.method === "POST" ? await request.json().catch(() => ({})) : Object.fromEntries(url.searchParams.entries());
    const job = String(params._splat || "").replace(/\/+$/, "");
    const started = Date.now();
    let result;
    if (job === "agents") result = body.task_id ? await agentRunOne(base44, body.task_id, origin) : await agentsTick(base44, origin);
    else if (job === "sleep-info") result = await sleepInfo(base44, body.task_id);
    else if (job === "hourly") result = await hourly(base44, origin);
    else if (job === "docs") result = await docsTick(base44);
    else if (job === "maintenance") result = await maintenance(base44);
    else if (job === "selftest") result = await selfTest(base44);
    else if (job === "apitest") {
      result = await apiSelfTest(context, origin);
      // Ergebnis im Admin-Protokoll ablegen (sichtbar im Admin-Bereich der App).
      await base44.asServiceRole.entities.AdminAudit.create({ admin_id: context.user.id, admin_email: context.user.email, action: "systemtest", target: `${result.passed} ok / ${result.failed} Fehler`, detail: result }).catch(() => {});
    }
    else return Response.json({ error: "Unbekannter Job." }, { status: 404 });
    return Response.json({ ok: true, job, ms: Date.now() - started, ...result });
  } catch (e) {
    return errorResponse(e);
  }
}

export const Route = createFileRoute("/api/cron/$")({
  server: {
    middleware: [requireUserRoute],
    handlers: { GET: handle, POST: handle },
  },
});
