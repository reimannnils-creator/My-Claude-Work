// WidgetGen: echte Widgets für Home- und Sperrbildschirm von iPhone und iPad.
// Die KI gestaltet das Aussehen als HTML (die App rendert es als Bild ins Widget) und legt
// Live-Werte (Uhrzeit, Datum, Akku, Countdown …) als Ebenen darüber, die im Widget live bleiben.
import { ApiError, str, clip, nowIso, pageItems } from "@/lib/server/util.server";
import { complete } from "@/lib/server/llm.server";
import { resolveTier } from "@/lib/server/plans.server";

export const WIDGET_SIZES = {
  small: [170, 170], medium: [364, 170], large: [364, 382], extraLarge: [720, 338],
  rectangular: [172, 76], circular: [76, 76],
};
const KINDS = ["time", "date", "weekday", "battery", "countdown", "text", "greeting", "week"];
const POSITIONS = ["topLeading", "top", "topTrailing", "leading", "center", "trailing", "bottomLeading", "bottom", "bottomTrailing"];
const COLORS = ["ink", "white", "magenta", "berry", "yellow", "ivory", "blush"];
const WEIGHTS = ["ultraLight", "light", "regular", "semibold", "bold"];

export const WIDGET_GUIDE = `So baust du ein Widget:
- Größen in Pixeln: small 170×170, medium 364×170, large 364×382, extraLarge 720×338 (nur iPad), rectangular 172×76 und circular 76×76 (Sperrbildschirm).
- Das Aussehen ist EINE HTML-Datei in genau dieser Größe: html und body mit margin 0, fester Breite und Höhe, overflow hidden, alles inline (CSS, SVG), keine externen Dateien, keine Web-Schriften, kein JavaScript – sie wird als Bild gerendert. Schrift: -apple-system, system-ui. Mindestens 12 px Abstand zum Rand. Hochwertig, ruhig, gut lesbar.
- Für den Sperrbildschirm: einfarbig weiß auf transparentem Hintergrund, kräftige Formen, sehr wenig Text.
- Live-Werte NICHT ins HTML schreiben, sondern als layers angeben – sie bleiben im Widget aktuell: time (Uhrzeit), date (Datum), weekday (Wochentag), week (Kalenderwoche), battery (Akku), countdown (mit text als Titel und target als ISO-Datum), greeting (Guten Morgen …), text (fester Text).
- Jede Ebene: kind, position (topLeading, top, topTrailing, leading, center, trailing, bottomLeading, bottom, bottomTrailing), size (Schriftgröße in pt, Uhrzeit groß z. B. 36–48), color (ink, white, magenta, berry, yellow, ivory, blush – passend zum Hintergrund), weight (ultraLight, light, regular, semibold, bold). Plane im HTML freien Platz dort, wo Ebenen liegen.
- Platzhalter im HTML, die beim Rendern ersetzt werden: {{date}}, {{weekday}}, {{name}}.`;

const pick = (v, list, d) => (list.includes(v) ? v : d);

/// Macht aus beliebigen KI-Angaben ein vollständiges Widget, wie es die App erwartet.
export function normalizeSpec({ id = "", name, family, html, layers }) {
  const fam = WIDGET_SIZES[family] ? family : "small";
  const lay = (Array.isArray(layers) ? layers : []).slice(0, 8).map((l, i) => {
    const kind = pick(l?.kind, KINDS, "text");
    const target = l?.target && !Number.isNaN(Date.parse(l.target)) ? new Date(l.target).toISOString() : null;
    return {
      id: `l${i}-${Math.random().toString(36).slice(2, 8)}`,
      kind,
      text: str(l?.text, 80),
      ...(target ? { target } : {}),
      position: pick(l?.position, POSITIONS, kind === "time" ? "topLeading" : "bottomLeading"),
      size: Math.min(72, Math.max(8, Number(l?.size) || (kind === "time" ? 40 : 14))),
      weight: pick(l?.weight, WEIGHTS, kind === "time" ? "ultraLight" : "light"),
      color: pick(l?.color, COLORS, "ink"),
    };
  });
  return {
    id,
    name: clip(str(name, 60).trim() || "Mein Widget", 60),
    family: fam,
    background: "html",
    colors: [],
    html: str(html, 120000),
    layers: lay,
    updated: nowIso(),
    ai: true,
  };
}

/// Prüft das Plan-Limit und legt das Widget an bzw. ändert es.
export async function saveWidget(ctx, spec, id = null) {
  const sr = ctx.sr;
  const data = { name: spec.name, family: spec.family, spec: JSON.stringify(spec) };
  if (id) {
    const w = await sr.entities.UserWidget.get(id).catch(() => null);
    if (!w || w.owner_id !== ctx.user.id) throw new ApiError(404, "Widget nicht gefunden.", "not_found");
    const saved = await sr.entities.UserWidget.update(id, data);
    return { ...saved, spec: JSON.stringify({ ...spec, id }) };
  }
  if (!ctx.unlimited) {
    const limit = Number(ctx.limits.widgets || 0);
    const count = pageItems(await sr.entities.UserWidget.filter({ owner_id: ctx.user.id }, { limit: 500 })).length;
    if (count >= limit) {
      throw new ApiError(429, `Im ${ctx.limits.label}-Plan kannst du ${limit} eigene${limit === 1 ? "s Widget" : " Widgets"} anlegen. Lösche eins in WidgetGen oder wechsle den Plan.`, "limit", { scope: "widgets", limit, used: count });
    }
  }
  const created = await sr.entities.UserWidget.create({ ...data, owner_id: ctx.user.id });
  const withId = { ...spec, id: created.id };
  await sr.entities.UserWidget.update(created.id, { spec: JSON.stringify(withId) }).catch(() => {});
  return { ...created, spec: JSON.stringify(withId) };
}

/// KI entwirft ein Widget (oder überarbeitet ein bestehendes) und liefert name, html und layers.
export async function designWidget(ctx, { prompt, family, current = null }) {
  const fam = WIDGET_SIZES[family] ? family : (current?.family || "small");
  const [w, h] = WIDGET_SIZES[fam];
  const { message } = await complete(ctx.base44, {
    model: resolveTier(ctx, "standard").model,
    messages: [
      { role: "system", content: `Du bist der Widget-Designer von StrawMind und baust echte iPhone- und iPad-Widgets.\n${WIDGET_GUIDE}\n\nAntworte NUR mit einem \`\`\`json-Block: {"name": "...", "html": "<html>…</html>", "layers": [ … ]}. Größe dieses Widgets: ${fam} = ${w}×${h} px.` },
      { role: "user", content: current ? `Überarbeite dieses Widget: ${prompt}\n\nBisher:\n\`\`\`json\n${clip(JSON.stringify({ name: current.name, html: current.html, layers: current.layers }), 60000)}\n\`\`\`` : `Wunsch: ${prompt}` },
    ],
    maxTokens: 10000,
  });
  const text = message.content || "";
  const m = text.match(/```json\s*([\s\S]*?)```/i) || text.match(/(\{[\s\S]*\})/);
  let out = null;
  try { out = JSON.parse(m ? m[1] : text); } catch { out = null; }
  if (!out || !/<(html|body|div|svg|style)/i.test(out.html || "")) throw new ApiError(502, "Die KI hat kein gültiges Widget geliefert. Bitte beschreibe es etwas anders.", "ai");
  return normalizeSpec({ name: out.name || current?.name, family: fam, html: out.html, layers: out.layers });
}
