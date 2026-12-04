import { useEffect, useMemo, useState } from "react";
import { Icon } from "./icons";
import { useSM } from "./StrawMindWeb";

// Widgets wie in der App: HTML-Hintergrund (ohne Skripte, in einer abgeschotteten Vorschau) plus Live-Ebenen
// (Uhrzeit, Datum, Akku, Countdown …). Gleiche Größen wie auf iPhone und iPad.

export const FAMILIES = {
  small: { w: 170, h: 170, title: "Klein" },
  medium: { w: 364, h: 170, title: "Mittel" },
  large: { w: 364, h: 382, title: "Groß" },
  extraLarge: { w: 720, h: 338, title: "Extragroß · iPad" },
  rectangular: { w: 172, h: 76, title: "Sperrbildschirm" },
  circular: { w: 76, h: 76, title: "Rund" },
  inline: { w: 234, h: 26, title: "Zeile" },
};

const COLORS = { ink: "#000", white: "#fff", magenta: "#FF009E", berry: "#E5007F", yellow: "#FFEB00", ivory: "#FFFDD5", blush: "#FFC3E7" };
const WEIGHTS = { ultraLight: 200, thin: 200, light: 300, regular: 400, semibold: 600, bold: 700 };
const POS = {
  topLeading: ["flex-start", "flex-start", "left"], top: ["flex-start", "center", "center"], topTrailing: ["flex-start", "flex-end", "right"],
  leading: ["center", "flex-start", "left"], center: ["center", "center", "center"], trailing: ["center", "flex-end", "right"],
  bottomLeading: ["flex-end", "flex-start", "left"], bottom: ["flex-end", "center", "center"], bottomTrailing: ["flex-end", "flex-end", "right"],
};

export function parseSpec(spec) {
  if (!spec) return null;
  if (typeof spec === "object") return spec;
  try { return JSON.parse(spec); } catch { return null; }
}

const hex = (n) => (typeof n === "string" ? n : `#${(Number(n) >>> 0).toString(16).padStart(6, "0").slice(-6)}`);

function fillTokens(html, name, now) {
  const date = now.toLocaleDateString("de-DE", { day: "numeric", month: "long" });
  const weekday = now.toLocaleDateString("de-DE", { weekday: "long" });
  return String(html || "").replaceAll("{{date}}", date).replaceAll("{{weekday}}", weekday).replaceAll("{{name}}", name || "");
}

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const y = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t - y) / 86400000 + 1) / 7);
}

function countdown(target, now) {
  if (!target) return "–";
  const s = (new Date(target) - now) / 1000;
  if (Number.isNaN(s)) return "–";
  if (s <= 0) return "Heute";
  const days = Math.floor(s / 86400);
  if (days >= 1) return days === 1 ? "1 Tag" : `${days} Tage`;
  const h = Math.floor(s / 3600);
  if (h >= 1) return `${h} Std.`;
  return `${Math.max(1, Math.floor(s / 60))} Min.`;
}

function useBattery() {
  const [b, setB] = useState(null);
  useEffect(() => {
    let off = false;
    navigator.getBattery?.().then((bat) => { if (!off) setB(bat.level); bat.addEventListener?.("levelchange", () => setB(bat.level)); }).catch(() => {});
    return () => { off = true; };
  }, []);
  return b;
}

function useNow(ms = 30000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const t = setInterval(() => setNow(new Date()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

/** Ein Widget in Originalgröße, auf `width` skaliert. */
export function WidgetView({ spec, width, name = "" }) {
  const fam = FAMILIES[spec?.family] || FAMILIES.small;
  const scale = (width || fam.w) / fam.w;
  const now = useNow();
  const battery = useBattery();
  const srcDoc = useMemo(() => (spec?.background === "html" || (!spec?.background && spec?.html) ? fillTokens(spec.html, name, now) : null), [spec, name, now]);
  if (!spec) return null;
  const radius = (spec.family === "circular" ? 38 : ["rectangular", "inline"].includes(spec.family) ? 14 : 24) * scale;
  const colors = (spec.colors || []).map(hex);
  let bg = "#fff";
  if (spec.background === "color") bg = colors[0] || "#fff";
  else if (spec.background === "gradient") bg = `linear-gradient(135deg, ${(colors.length ? colors : ["#FFFFA2", "#FFFDD5"]).join(", ")})`;
  else if (spec.background === "photo") bg = spec.photoURL ? `center/cover url("${spec.photoURL}")` : "#FFFDD5";
  const pad = (spec.family === "inline" ? 0 : ["circular", "rectangular"].includes(spec.family) ? 6 : spec.family === "extraLarge" ? 18 : 14) * scale;
  const groups = [];
  for (const l of spec.layers || []) {
    const p = POS[l.position] ? l.position : "topLeading";
    let g = groups.find((x) => x.p === p);
    if (!g) { g = { p, layers: [] }; groups.push(g); }
    g.layers.push(l);
  }
  const hour = now.getHours();
  const greet = hour < 5 ? "Gute Nacht" : hour < 11 ? "Guten Morgen" : hour < 17 ? "Hallo" : hour < 22 ? "Guten Abend" : "Gute Nacht";
  const text = (l) => {
    switch (l.kind) {
      case "time": return now.toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
      case "date": return now.toLocaleDateString("de-DE", { day: "numeric", month: "long" });
      case "weekday": return now.toLocaleDateString("de-DE", { weekday: "long" });
      case "week": return `KW ${isoWeek(now)}`;
      case "battery": return battery != null ? `${Math.round(battery * 100)} %` : "– %";
      case "greeting": return greet;
      case "countdown": return countdown(l.target, now);
      default: return l.text || "Text";
    }
  };
  return (
    <div className="wframe" style={{ width: fam.w * scale, height: fam.h * scale, borderRadius: radius, background: bg }}>
      {srcDoc != null && (
        <iframe title={spec.name || "Widget"} sandbox="" srcDoc={srcDoc} style={{ width: fam.w, height: fam.h, transform: `scale(${scale})` }} tabIndex={-1} />
      )}
      <div className="wlayers" style={{ padding: pad }}>
        {groups.map((g) => {
          const [v, h, align] = POS[g.p];
          return (
            <div key={g.p} className="wl-group" style={{ inset: pad, justifyContent: v, alignItems: h, textAlign: align }}>
              {g.layers.map((l, i) => {
                const size = Math.max(8, (l.size || 28) * scale);
                const style = { fontSize: size, fontWeight: WEIGHTS[l.weight] || 200, color: COLORS[l.color] || "#000", lineHeight: 1.05, fontVariantNumeric: "tabular-nums", letterSpacing: size > 24 ? "-0.02em" : 0 };
                if (l.kind === "countdown") {
                  return (
                    <div key={i} style={{ color: style.color }}>
                      {l.text && <div style={{ fontSize: Math.max(8, (l.size || 28) * 0.45 * scale), fontWeight: 300, opacity: .8 }}>{l.text}</div>}
                      <div style={style}>{text(l)}</div>
                    </div>
                  );
                }
                return (
                  <div key={i} style={style}>
                    {l.kind === "battery" && <Icon name="battery" size={size * 1.1} stroke={1.4} style={{ display: "inline-block", verticalAlign: "-0.2em", marginRight: 4 * scale }} />}
                    {text(l)}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ---------------- WidgetGen (Apps-Tab) ----------------

const IDEAS = ["Uhrzeit und Akku in Pink", "Countdown bis zu den Ferien", "Wochentag groß, ganz schlicht", "Guten-Morgen-Widget mit Sonne"];

export function WidgetGen() {
  const { api, me, toast, openPaywall } = useSM();
  const [items, setItems] = useState([]);
  const [limit, setLimit] = useState(null);
  const [prompt, setPrompt] = useState("");
  const [family, setFamily] = useState("small");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [open, setOpen] = useState(null);
  const name = api.demo ? "Alex" : (me?.user?.display_name || (me?.user?.full_name || "").split(" ")[0] || "");
  const load = async () => {
    try { const r = await api.call("widgets/list"); setItems(r?.items || []); setLimit(r?.limit ?? null); } catch (e) { setError(e.message); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const build = async (refineId = null, text = prompt) => {
    if (!text.trim()) return;
    setBusy(true); setError(null);
    try {
      const r = await api.call("widgets/create_ai", { prompt: text, family, ...(refineId ? { id: refineId } : {}) });
      toast(`Widget fertig · ${r?.units ?? 10} E`);
      setPrompt("");
      await load();
      if (r?.widget) setOpen(r.widget.id);
    } catch (e) {
      setError(e.message);
      if (e.isLimit) openPaywall();
    }
    setBusy(false);
  };
  const remove = async (w) => {
    setItems((l) => l.filter((x) => x.id !== w.id));
    setOpen(null);
    try { await api.call("widgets/delete", { id: w.id }); } catch { load(); }
  };
  const current = items.find((w) => w.id === open);
  if (current) {
    const spec = parseSpec(current.spec) || {};
    return <WidgetDetail w={current} spec={{ ...spec, family: spec.family || current.family }} name={name} busy={busy} onBack={() => setOpen(null)} onRefine={(t) => build(current.id, t)} onDelete={() => remove(current)} error={error} />;
  }
  return (
    <div className="page-pad sm-wide" style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div className="card" style={{ maxWidth: "none", padding: 16, gap: 12 }}>
        <div className="card-head"><span className="plate pink"><Icon name="widget" size={20} /></span><span><div className="t">Widget bauen</div><div className="s">Beschreibe es – StrawMind gestaltet es für iPhone und iPad.</div></span></div>
        <textarea className="field" rows={3} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="z. B. Uhrzeit und Akku auf einem zarten pinken Verlauf" />
        <div className="pills" style={{ paddingTop: 0 }}>{IDEAS.map((i) => <button key={i} className="pill" onClick={() => setPrompt(i)}>{i}</button>)}</div>
        <div className="pills" style={{ paddingTop: 0 }}>
          {["small", "medium", "large", "extraLarge", "rectangular"].map((f) => <button key={f} className={"pill" + (family === f ? " on" : "")} onClick={() => setFamily(f)}>{FAMILIES[f].title}</button>)}
        </div>
        {error && <div className="banner" style={{ margin: 0 }}><Icon name="info" size={18} />{error}</div>}
        <button className="btn dark full" disabled={busy || !prompt.trim()} onClick={() => build()}>{busy ? "Baut …" : "Widget bauen · 10 E"}</button>
      </div>
      <div>
        <div className="group-title" style={{ padding: "0 4px 10px", display: "flex" }}>Meine Widgets<span style={{ marginLeft: "auto" }}>{items.length}{limit != null ? ` von ${limit}` : ""}</span></div>
        {!items.length ? (
          <div className="empty"><Icon name="widget" size={40} stroke={1.2} /><p>Noch keine Widgets. Beschreib oben dein erstes – oder sag im Chat „Bau mir ein Widget …“.</p></div>
        ) : (
          <div className="wgrid">
            {items.map((w) => {
              const spec = { ...(parseSpec(w.spec) || {}), family: (parseSpec(w.spec) || {}).family || w.family };
              const fam = FAMILIES[spec.family] || FAMILIES.small;
              const width = Math.min(fam.w, spec.family === "extraLarge" ? 340 : spec.family === "small" || spec.family === "rectangular" || spec.family === "circular" ? 170 : 300);
              return (
                <button key={w.id} className="wcard" onClick={() => setOpen(w.id)}>
                  <WidgetView spec={spec} width={width} name={name} />
                  <span style={{ fontSize: ".9em", fontWeight: 300 }}>{w.name}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
      <div className="group">
        <div className="group-title">So kommt es auf den Bildschirm</div>
        <div className="group-body">
          <div className="row"><span className="ico">1</span><span className="grow">StrawMind-App auf dem iPhone oder iPad öffnen – deine Widgets sind dort schon da.</span></div>
          <div className="row"><span className="ico">2</span><span className="grow">Home-Bildschirm lange drücken, „Bearbeiten“ → „Widget hinzufügen“.</span></div>
          <div className="row"><span className="ico">3</span><span className="grow">„StrawMind · Eigenes Widget“ wählen und dein Widget aussuchen.</span></div>
        </div>
      </div>
    </div>
  );
}

function WidgetDetail({ w, spec, name, busy, onBack, onRefine, onDelete, error }) {
  const [text, setText] = useState("");
  const fam = FAMILIES[spec.family] || FAMILIES.small;
  return (
    <div className="page-pad sm-readable" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <button className="chip-btn" style={{ alignSelf: "flex-start" }} onClick={onBack}><Icon name="chevronLeft" size={16} />Meine Widgets</button>
      <div style={{ display: "flex", justifyContent: "center", padding: "18px 0", background: "linear-gradient(160deg,#FFFDD5,#FFE6F4)", borderRadius: 28 }}>
        <WidgetView spec={spec} width={Math.min(fam.w * (fam.w < 200 ? 1.4 : 1), 680)} name={name} />
      </div>
      <div><div className="big-title" style={{ margin: 0 }}>{w.name}</div><div style={{ color: "var(--ink2)" }}>{fam.title} · {(spec.layers || []).length} Live-Ebenen</div></div>
      <div className="card" style={{ maxWidth: "none", padding: 16 }}>
        <div className="card-head"><span className="plate pink"><Icon name="sparkle" size={19} /></span><span className="t">Mit KI ändern</span></div>
        <textarea className="field" rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="z. B. Mach den Hintergrund heller und die Uhr größer" />
        {error && <div className="banner" style={{ margin: 0 }}>{error}</div>}
        <button className="btn dark full" disabled={busy || !text.trim()} onClick={() => onRefine(text)}>{busy ? "Ändert …" : "Ändern · 10 E"}</button>
      </div>
      <button className="btn full" style={{ color: "var(--berry)", background: "rgba(229,0,127,.08)" }} onClick={onDelete}><Icon name="trash" size={18} />Widget löschen</button>
    </div>
  );
}
