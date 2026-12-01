// Öffentliche Endpunkte ohne Anmeldung: QR-Weiterleitung, Umfragen, veröffentlichte Apps und Dokumente, Plan-Übersicht.
import { waitUntil } from "base44:runtime";
import { ApiError, errorResponse, nowIso, str, pageItems, firstWhere, escapeHtml } from "@/lib/server/util.server";
import { loadSettings, plansFrom } from "@/lib/server/plans.server";
import { markdownToHtml } from "@/lib/server/files.server";
import { PRODUCTS } from "@/lib/server/storekit.server";

const HTML_HEADERS = { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60", "X-Content-Type-Options": "nosniff" };

function page(title, body) {
  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title>
<style>:root{color-scheme:light dark}body{font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text",system-ui,sans-serif;max-width:720px;margin:0 auto;padding:32px 20px;line-height:1.6}
h1{font-family:-apple-system,"SF Pro Rounded",system-ui;letter-spacing:-.02em}a{color:#db2777}.muted{opacity:.6;font-size:14px}</style></head><body>${body}</body></html>`;
}

async function hashKey(request, salt) {
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for") || "";
  const ua = request.headers.get("user-agent") || "";
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}|${ip}|${ua}`));
  return [...new Uint8Array(buf)].slice(0, 12).map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Umfrage für die öffentliche Teilnahme (ohne Ergebnisse, ohne Besitzer).
export async function getSurveyPublic(sr, code) {
  const s = await firstWhere(sr.entities.Survey, { share_code: str(code, 20) });
  if (!s) throw new ApiError(404, "Umfrage nicht gefunden.");
  return { title: s.title, description: s.description || "", questions: s.questions || [], is_active: s.is_active !== false };
}

export async function submitSurveyPublic(sr, code, rawAnswers, request) {
  const s = await firstWhere(sr.entities.Survey, { share_code: str(code, 20) });
  if (!s) throw new ApiError(404, "Umfrage nicht gefunden.");
  if (s.is_active === false) throw new ApiError(410, "Diese Umfrage ist geschlossen.");
  const voter = await hashKey(request, s.id);
  if (await firstWhere(sr.entities.SurveyResponse, { survey_id: s.id, voter_key: voter })) throw new ApiError(409, "Du hast bereits teilgenommen.");
  const answers = {};
  for (const q of s.questions || []) {
    const v = rawAnswers?.[q.id];
    if (v == null || v === "") continue;
    if (q.type === "text") answers[q.id] = str(v, 2000);
    else if (q.type === "multi") answers[q.id] = (Array.isArray(v) ? v : [v]).map((x) => str(x, 120)).filter((x) => q.options.includes(x));
    else if (q.options.includes(String(v))) answers[q.id] = String(v);
  }
  if (!Object.keys(answers).length) throw new ApiError(400, "Bitte beantworte mindestens eine Frage.");
  await sr.entities.SurveyResponse.create({ survey_id: s.id, voter_key: voter, answers });
  return { ok: true };
}

export async function handlePublic(request, path, routeContext) {
  try {
    const base44 = routeContext.getBase44();
    const sr = base44.asServiceRole;
    const parts = String(path || "").replace(/^\/+|\/+$/g, "").split("/");
    const [kind, id] = parts;

    if (kind === "q" && id) {
      const link = await firstWhere(sr.entities.QRLink, { code: str(id, 20) });
      if (!link) return new Response(page("Nicht gefunden", "<h1>Dieser QR-Code ist nicht mehr aktiv.</h1>"), { status: 404, headers: HTML_HEADERS });
      const work = sr.entities.QRLink.update(link.id, { scans: (link.scans || 0) + 1, last_scan: nowIso() }).catch(() => {});
      waitUntil(work);
      if (!/^https?:\/\//i.test(link.target_url)) return new Response("Ungültiges Ziel", { status: 400 });
      return Response.redirect(link.target_url, 302);
    }

    if (kind === "survey" && id) {
      if (request.method === "GET") return Response.json({ survey: await getSurveyPublic(sr, id) });
      const body = await request.json().catch(() => ({}));
      return Response.json(await submitSurveyPublic(sr, id, body.answers, request));
    }

    if (kind === "app" && id) {
      const app = await firstWhere(sr.entities.UserApp, { slug: str(id, 80) });
      if (!app || !app.is_published) return new Response(page("Nicht veröffentlicht", "<h1>Diese App ist nicht (mehr) veröffentlicht.</h1>"), { status: 404, headers: HTML_HEADERS });
      const res = await fetch(app.html_url);
      const html = await res.text();
      return new Response(html, {
        headers: {
          ...HTML_HEADERS,
          // Eigene Herkunft ohne Zugriff auf StrawMind-Daten
          "Content-Security-Policy": "sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads",
        },
      });
    }

    if (kind === "doc" && id) {
      const doc = await sr.entities.LivingDoc.get(str(id, 40)).catch(() => null);
      if (!doc || !doc.is_public) return new Response(page("Nicht öffentlich", "<h1>Dieses Dokument ist nicht öffentlich.</h1>"), { status: 404, headers: HTML_HEADERS });
      const html = markdownToHtml(doc.content || "", doc.title);
      const stamp = doc.last_updated ? new Date(doc.last_updated).toLocaleString("de-DE", { timeZone: "Europe/Berlin" }) : "";
      return new Response(html.replace("</body>", `<p class="muted" style="margin-top:40px;opacity:.6;font-size:13px">Lebendes Dokument · Version ${doc.version || 0}${stamp ? " · aktualisiert " + escapeHtml(stamp) : ""} · erstellt mit StrawMind</p></body>`), { headers: HTML_HEADERS });
    }

    if (kind === "plans") {
      const settings = await loadSettings(sr);
      const plans = plansFrom(settings);
      return Response.json({ plans, products: PRODUCTS, support_email: settings.support_email || "", maintenance_message: settings.maintenance_message || "" });
    }

    if (kind === "announcements") {
      const items = pageItems(await sr.entities.Announcement.filter({ active: true }, { sort: "-created_date", limit: 5 })).filter((x) => !x.until || new Date(x.until) > new Date());
      return Response.json({ items: items.map(({ id: aid, text, level }) => ({ id: aid, text, level })) });
    }

    if (kind === "health") return Response.json({ ok: true, time: nowIso() });

    throw new ApiError(404, "Nicht gefunden.");
  } catch (e) {
    return errorResponse(e);
  }
}
