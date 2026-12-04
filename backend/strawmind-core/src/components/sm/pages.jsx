import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { Logo } from "./logo";
import { Markdown } from "./markdown";
import { useSM } from "./StrawMindWeb";
import { WidgetGen } from "./widget";

const ago = (iso) => {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso)) / 1000;
  if (s < 60) return "gerade eben";
  if (s < 3600) return `vor ${Math.round(s / 60)} Min.`;
  if (s < 86400) return `vor ${Math.round(s / 3600)} Std.`;
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
};

function Header({ title, back, right }) {
  return (
    <div className="page-pad sm-wide" style={{ paddingBottom: 0, display: "flex", alignItems: "center", gap: 10 }}>
      {back && <button className="chip-btn" onClick={back} aria-label="Zurück"><Icon name="chevronLeft" size={16} />Zurück</button>}
      {!back && <h1 className="big-title" style={{ flex: 1 }}>{title}</h1>}
      {back && <span style={{ flex: 1 }} />}
      {right}
    </div>
  );
}

// ================= Agent =================

const STATE = {
  queued: ["In der Warteschlange", "clock", "idle"], running: ["Arbeitet", "bolt", "running"], waiting: ["Wartet auf dich", "chat", "waiting"],
  sleeping: ["Macht Pause", "clock", "idle"], paused: ["Pausiert", "pause", "idle"], done: ["Fertig", "check", "done"], failed: ["Fehlgeschlagen", "close", "idle"], stopped: ["Beendet", "stop", "idle"],
};
const StateBadge = ({ s }) => { const [l, i, c] = STATE[s] || STATE.queued; return <span className={"state " + c}><Icon name={i} size={13} />{l}</span>; };
const active = (s) => ["queued", "running", "waiting", "sleeping", "paused"].includes(s);

export function AgentPage() {
  const { api, subId, setSubId, openPaywall } = useSM();
  const [tasks, setTasks] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [goal, setGoal] = useState("");
  const [models, setModels] = useState([]);
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    try { const r = await api.call("agent/list"); setTasks(r?.items || []); } catch (e) { setError(e.message); }
    setLoaded(true);
  }, [api]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  useEffect(() => { api.call("agent/models").then((r) => { setModels(r?.models || []); setModel(r?.default || ""); }).catch(() => {}); }, [api]);
  if (subId && subId !== "new") return <AgentDetail id={subId} onBack={() => { setSubId(null); load(); }} />;
  const start = async () => {
    if (!goal.trim()) return;
    setBusy(true); setError(null);
    try {
      const r = await api.call("agent/create", { goal, ...(model ? { model } : {}) });
      setGoal("");
      await load();
      if (r?.task?.id) setSubId(r.task.id);
    } catch (e) { setError(e.message); if (e.isLimit) openPaywall(); }
    setBusy(false);
  };
  const m = models.find((x) => x.id === model);
  return (
    <>
      <div className="sm-glow" />
      <div className="sm-scroll" style={{ position: "relative", zIndex: 1 }}>
        <Header title="Agent" />
        <div className="page-pad sm-wide" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="card" style={{ maxWidth: "none", padding: 16, gap: 12 }}>
            <div className="card-head"><span className="plate pink"><Icon name="agent" size={20} /></span><span><div className="t">Neue Aufgabe</div><div className="s">Der Agent plant, recherchiert, schreibt Dateien und meldet sich, wenn er fertig ist.</div></span></div>
            <textarea className="field" rows={3} value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Beschreibe die Aufgabe … z. B. Vergleiche die 5 besten Lern-Apps und schreib einen Bericht." />
            <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
              {models.length > 0 && (
                <select className="field" style={{ width: "auto", flex: 1, minWidth: 200 }} value={model} onChange={(e) => setModel(e.target.value)} aria-label="Modell">
                  {models.map((x) => <option key={x.id} value={x.id} disabled={x.allowed === false}>{x.label} · {x.units} E pro Schritt{x.allowed === false ? " (höherer Plan)" : ""}</option>)}
                </select>
              )}
              <button className="btn dark" disabled={busy || !goal.trim()} onClick={start}>{busy ? "Startet …" : "Agent starten"}</button>
            </div>
            {m && <div style={{ fontSize: ".85em", color: "var(--ink2)" }}>{m.label}: {m.units} Einheiten pro Schritt. Ist das Tageslimit erreicht, macht der Agent Pause und arbeitet morgen weiter.</div>}
            {error && <div className="banner" style={{ margin: 0 }}><Icon name="info" size={18} />{error}</div>}
          </div>
          {loaded && !tasks.length && <div className="empty"><Icon name="agent" size={40} stroke={1.2} /><p>Noch keine Aufgaben.</p></div>}
          {tasks.map((t) => {
            const todos = t.todos || [];
            const done = todos.filter((x) => x.status === "done").length;
            return (
              <button key={t.id} className="task" onClick={() => setSubId(t.id)}>
                <div className="h"><b>{t.title || "Aufgabe"}</b><StateBadge s={t.status} /></div>
                {t.pending_question && <div style={{ fontSize: ".92em" }}>{t.pending_question.question}</div>}
                {todos.length > 0 && <div className="progress"><i style={{ width: `${(100 * done) / todos.length}%` }} /></div>}
                <div style={{ fontSize: ".82em", color: "var(--ink2)" }}>{todos.length ? `${done} von ${todos.length} Schritten · ` : ""}{t.step_count || 0} Aktionen{t.units_used ? ` · ${t.units_used} E` : ""} · {ago(t.updated_date)}</div>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}

function AgentDetail({ id, onBack }) {
  const { api } = useSM();
  const [task, setTask] = useState(null);
  const [events, setEvents] = useState([]);
  const [files, setFiles] = useState([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState(null);
  const seq = useRef(0);
  const last = useRef(Date.now());
  const live = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const r = await api.call("agent/get", { id, since_seq: seq.current });
      if (r?.task) setTask(r.task);
      if (r?.events?.length) {
        seq.current = Math.max(seq.current, ...r.events.map((e) => e.seq || 0));
        last.current = Date.now();
        setEvents((list) => { const ids = new Set(list.map((e) => e.id)); return [...list, ...r.events.filter((e) => !ids.has(e.id))]; });
      }
      if (r?.files) setFiles(r.files);
      return r?.task;
    } catch (e) { setError(e.message); return null; }
  }, [api, id]);
  // Wie in der App: alle paar Sekunden nachsehen; hängt eine Aufgabe in der Warteschlange, direkt anschieben.
  useEffect(() => {
    let off = false;
    (async () => {
      let t = await refresh();
      while (!off) {
        await new Promise((r) => setTimeout(r, t?.status === "running" ? 3000 : 8000));
        if (off) break;
        t = await refresh();
        if (!api.demo && t?.status === "queued" && Date.now() - last.current > 12000 && !live.current) {
          live.current = true;
          try { for await (const ev of api.stream("agent/run", { id, budget_ms: 90000 })) { if (ev.event === "event") last.current = Date.now(); } } catch { /* läuft schon im Hintergrund */ }
          live.current = false;
        }
      }
    })();
    return () => { off = true; };
  }, [api, id, refresh]);
  const control = async (action) => { try { const r = await api.call(`agent/${action}`, { id }); if (r?.task) setTask(r.task); if (action === "delete") onBack(); else refresh(); } catch (e) { setError(e.message); } };
  const send = async (text) => {
    const t = (text ?? msg).trim();
    if (!t) return;
    setMsg("");
    try { const r = await api.call("agent/message", { id, text: t }); if (r?.task) setTask(r.task); refresh(); } catch (e) { setError(e.message); }
  };
  const openFile = async (f) => {
    try { const r = await api.call("agent/file", { task_id: id, path: f.path }); const url = r?.file?.url; if (url) window.open(url, "_blank", "noopener"); else if (r?.file?.content) { const b = new Blob([r.file.content], { type: f.mime || "text/plain" }); window.open(URL.createObjectURL(b), "_blank"); } } catch (e) { setError(e.message); }
  };
  if (!task) return <div className="empty"><div className="dots"><i /><i /><i /></div></div>;
  const todos = task.todos || [];
  return (
    <div className="sm-scroll">
      <Header back={onBack} right={<StateBadge s={task.status} />} />
      <div className="page-pad sm-readable" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <div><h1 className="big-title" style={{ margin: "4px 0 6px" }}>{task.title}</h1><div style={{ color: "var(--ink2)" }}>{task.goal}</div></div>
        {task.pending_question && (
          <div className="question">
            <b style={{ fontWeight: 300 }}>{task.pending_question.question}</b>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{(task.pending_question.options || []).map((o) => <button key={o} className="chip-btn dark" onClick={() => send(o)}>{o}</button>)}</div>
          </div>
        )}
        {todos.length > 0 && (
          <div className="group"><div className="group-title">Plan</div><div className="group-body" style={{ padding: "10px 16px", display: "flex", flexDirection: "column", gap: 8 }}>
            {todos.map((t) => <div key={t.id} className={"todo " + t.status}><span className="b">{t.status === "done" && <Icon name="check" size={12} stroke={2.4} />}</span>{t.text}</div>)}
          </div></div>
        )}
        {task.result && <div className="card" style={{ maxWidth: "none" }}><div className="card-head"><span className="plate"><Icon name="check" size={19} /></span><span className="t">Ergebnis</span></div><Markdown text={task.result} /></div>}
        {files.length > 0 && (
          <div className="group"><div className="group-title">Arbeitsordner</div><div className="group-body">
            {files.map((f) => <button key={f.id || f.path} className="row" onClick={() => openFile(f)}><span className="ico"><Icon name="doc" size={16} /></span><span className="grow">{f.path}</span><span className="v" style={{ fontSize: ".85em" }}>v{f.version || 1}</span></button>)}
          </div></div>
        )}
        <div className="group"><div className="group-title">Verlauf</div><div>
          {[...events].reverse().slice(0, 60).map((e) => (
            <div key={e.id} className="ev">
              <span className={"ic" + (e.kind === "thought" ? " think" : e.kind === "tool" ? " tool" : "")}><Icon name={e.kind === "thought" ? "sparkle" : e.kind === "tool" ? "bolt" : e.kind === "plan" ? "note" : e.kind === "user" ? "person" : "check"} size={16} /></span>
              <span style={{ minWidth: 0 }}><div className="t">{e.title}</div>{e.detail && e.kind !== "status" && <div className="d">{String(e.detail).slice(0, 400)}</div>}<div className="d" style={{ color: "var(--ink3)" }}>{ago(e.created_date)}</div></span>
            </div>
          ))}
        </div></div>
        {error && <div className="banner" style={{ margin: 0 }}>{error}</div>}
        <div className="capsule glass" style={{ position: "sticky", bottom: 10 }}>
          <textarea rows={1} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Nachricht an den Agenten …" onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
          <button className="cbtn filled" onClick={() => send()} disabled={!msg.trim()} aria-label="Senden"><Icon name="arrowUp" stroke={2} /></button>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {["running", "queued"].includes(task.status) && <button className="chip-btn" onClick={() => control("pause")}><Icon name="pause" size={15} />Pausieren</button>}
          {["paused", "sleeping", "failed", "stopped"].includes(task.status) && <button className="chip-btn" onClick={() => control("resume")}><Icon name="play" size={15} />Fortsetzen</button>}
          {active(task.status) && <button className="chip-btn" onClick={() => control("stop")}><Icon name="stop" size={15} />Beenden</button>}
          <button className="chip-btn" style={{ color: "var(--berry)" }} onClick={() => { if (window.confirm("Aufgabe löschen?")) control("delete"); }}><Icon name="trash" size={15} />Löschen</button>
        </div>
      </div>
    </div>
  );
}

// ================= Apps =================

const TILE = [
  ["#FFF54A", "#FFFFA2", "#000"], ["#FFFDD5", "#FFC3E7", "#E5007F"], ["#FF69C5", "#FF009E", "#fff"], ["#FFFFA2", "#FFFDD5", "#000"],
  ["#FFC3E7", "#FFB2EE", "#E5007F"], ["#FFED17", "#FFF54A", "#000"], ["#FF7DCE", "#FF16A6", "#fff"], ["#FFFDD5", "#FFFFA2", "#FF009E"],
];
const CREATE = [
  ["widgetgen", "WidgetGen", "widget", "Eigene Widgets für Home- und Sperrbildschirm"], ["presentations", "Präsentationen", "presentation", "Folien vom Agenten gestalten lassen"],
  ["media", "Medien", "photos", "Bilder, Videos, Musik und Podcasts"], ["myapps", "Meine Apps", "app", "Von der KI gebaute Apps"],
];
const TOOLS = [
  ["sun", "StrawSun", "sun", "Wetter und 7-Tage-Vorschau"], ["notes", "StrawNotes", "note", "Notizen mit Tags"], ["date", "StrawDate", "calendar", "Termine und Erinnerungen"],
  ["cloud", "StrawCloud", "cloud", "Deine Dateien"], ["qr", "StrawQR", "qr", "QR-Codes mit Scan-Zähler"], ["draw", "StrawDraw", "pencil", "Zeichnen mit Apple Pencil"],
  ["docs", "StrawDocs", "doc", "Texte schreiben"], ["sheets", "StrawSheets", "table", "Tabellen mit Formeln"], ["converter", "Converter", "convert", "Bilder umwandeln, PDFs bauen"],
  ["tournament", "KI-Turniere", "trophy", "Modelle blind vergleichen"], ["livingdocs", "Lebende Dokumente", "livingdoc", "Halten sich selbst aktuell"], ["surveys", "Umfragen", "survey", "Fragen stellen, teilen, auswerten"],
];
const ALL_APPS = [...CREATE, ...TOOLS];

export function AppsPage() {
  const { subId, setSubId } = useSM();
  const app = ALL_APPS.find((a) => a[0] === subId);
  if (app) {
    return (
      <div className="sm-scroll">
        <Header back={() => setSubId(null)} right={<b style={{ fontWeight: 300 }}>{app[1]}</b>} />
        <AppBody id={app[0]} info={app} />
      </div>
    );
  }
  const grid = (title, apps, offset) => (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="group-title" style={{ padding: 0 }}>{title}</div>
      <div className="tiles">
        {apps.map(([id, name, icon, info], i) => {
          const [a, b, c] = TILE[(i + offset * 3) % TILE.length];
          return (
            <button key={id} className="tile" onClick={() => setSubId(id)} title={info}>
              <span className="face glass tap" style={{ background: `linear-gradient(135deg, ${a}e0, ${b}e0)`, color: c }}><Icon name={icon} stroke={1.6} /></span>
              <span>{name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
  return (
    <>
      <div className="sm-glow" />
      <div className="sm-scroll" style={{ position: "relative", zIndex: 1 }}>
        <Header title="Apps" />
        <div className="page-pad sm-wide" style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          {grid("Erstellen", CREATE, 1)}
          {grid("Werkzeuge", TOOLS, 0)}
        </div>
      </div>
    </>
  );
}

function AppBody({ id, info }) {
  switch (id) {
    case "widgetgen": return <WidgetGen />;
    case "notes": return <NotesApp />;
    case "date": return <DateApp />;
    case "cloud": return <CloudApp />;
    case "media": return <ListApp action="media/list" icon="photos" empty="Noch keine Medien." row={(x) => [x.title || x.kind, x.kind]} open={(x) => x.url} />;
    case "myapps": return <ListApp action="apps/list" icon="app" empty="Noch keine Apps. Bitte StrawMind im Chat: „Bau mir eine App …“." row={(x) => [x.title || x.slug, ago(x.updated_date)]} open={(x) => x.public_url} />;
    case "presentations": return <ListApp action="presentations/list" icon="presentation" empty="Noch keine Präsentationen." row={(x) => [x.title, `${x.slide_count || 0} Folien`]} />;
    case "surveys": return <ListApp action="surveys/list" icon="survey" empty="Noch keine Umfragen." row={(x) => [x.title, x.code ? `Code ${x.code}` : ""]} open={(x, r) => x.code && `${r.base_url || "/survey/"}${x.code}`} />;
    case "qr": return <ListApp action="qr/list" icon="qr" empty="Noch keine QR-Codes." row={(x) => [x.title || x.target_url, `${x.scans || 0} Scans`]} open={(x) => x.target_url} />;
    default: return <AppElsewhere id={id} info={info} />;
  }
}

/** Apps, die es nur in der iPhone- und iPad-App gibt: mit Weg in die App und Chat-Abkürzung. */
function AppElsewhere({ id, info }) {
  const { openChat, newChat, setTab } = useSM();
  const prompts = { sun: "Wie wird das Wetter heute und in den nächsten Tagen in Hamburg?", draw: "Hilf mir, eine Skizze zu planen.", docs: "Hilf mir, einen Text zu schreiben.", sheets: "Erstelle mir eine Tabelle mit Formeln für …", converter: "Ich möchte ein Bild umwandeln.", tournament: "Vergleiche zwei Modelle bei einer Frage.", livingdocs: "Erstelle ein lebendes Dokument, das sich selbst aktuell hält, zu …" };
  return (
    <div className="page-pad sm-readable">
      <div className="empty">
        <Icon name={info[2]} size={44} stroke={1.2} />
        <h2 style={{ margin: 0, fontWeight: 200, color: "var(--ink)" }}>{info[1]}</h2>
        <p style={{ margin: 0 }}>{info[3]}. Diese App nutzt du am besten in StrawMind für iPhone und iPad – deine Daten sind dort dieselben.</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center" }}>
          <a className="btn dark" href={`strawmind://apps/${id}`}>In der App öffnen</a>
          <button className="btn" style={{ background: "var(--fill)" }} onClick={() => { newChat(); setTab("chat"); setTimeout(() => window.dispatchEvent(new CustomEvent("sm-prefill", { detail: prompts[id] || "" })), 50); }}>Im Chat erledigen</button>
        </div>
      </div>
    </div>
  );
}

function ListApp({ action, icon, empty, row, open }) {
  const { api } = useSM();
  const [data, setData] = useState(null);
  useEffect(() => { api.call(action).then(setData).catch((e) => setData({ items: [], error: e.message })); }, [api, action]);
  if (!data) return <div className="empty"><div className="dots"><i /><i /><i /></div></div>;
  const items = data.items || [];
  return (
    <div className="page-pad sm-readable">
      {data.error && <div className="banner" style={{ margin: "0 0 12px" }}>{data.error}</div>}
      {!items.length ? <div className="empty"><Icon name={icon} size={40} stroke={1.2} /><p>{empty}</p></div> : (
        <div className="group-body">
          {items.map((x) => {
            const [t, s] = row(x);
            const url = open?.(x, data);
            return (
              <button key={x.id} className="row" onClick={() => url && window.open(url, "_blank", "noopener")}>
                <span className="ico"><Icon name={icon} size={16} /></span>
                <span className="grow"><div>{t}</div>{s && <div className="sub">{s}</div>}</span>
                {url && <Icon name="chevronRight" size={16} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NotesApp() {
  const { api } = useSM();
  const [items, setItems] = useState(null);
  const [edit, setEdit] = useState(null);
  const load = useCallback(() => api.call("notes/list").then((r) => setItems(r?.items || [])).catch(() => setItems([])), [api]);
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    const r = await api.call("notes/save", { ...(edit.id ? { id: edit.id } : {}), title: edit.title || "", body: edit.body || "", tags: edit.tags || [], pinned: !!edit.pinned, color: edit.color || "yellow" });
    setEdit(null);
    if (r) load();
  };
  if (edit) {
    return (
      <div className="page-pad sm-readable" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <input className="field" value={edit.title || ""} onChange={(e) => setEdit({ ...edit, title: e.target.value })} placeholder="Titel" style={{ fontSize: "1.3em" }} />
        <textarea className="field" rows={12} value={edit.body || ""} onChange={(e) => setEdit({ ...edit, body: e.target.value })} placeholder="Notiz …" />
        <div style={{ display: "flex", gap: 10 }}>
          <button className="btn dark" onClick={save}>Sichern</button>
          <button className="btn" style={{ background: "var(--fill)" }} onClick={() => setEdit(null)}>Abbrechen</button>
          {edit.id && <button className="btn" style={{ marginLeft: "auto", color: "var(--berry)" }} onClick={async () => { await api.call("notes/delete", { id: edit.id }); setEdit(null); load(); }}><Icon name="trash" size={18} /></button>}
        </div>
      </div>
    );
  }
  return (
    <div className="page-pad sm-wide" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <button className="btn dark" style={{ alignSelf: "flex-start" }} onClick={() => setEdit({})}><Icon name="plus" size={18} />Neue Notiz</button>
      {items && !items.length && <div className="empty"><Icon name="note" size={40} stroke={1.2} /><p>Noch keine Notizen.</p></div>}
      <div className="notes">
        {(items || []).map((n) => (
          <button key={n.id} className={"note-card" + (n.color === "pink" ? " pink" : "")} onClick={() => setEdit(n)}>
            <h4>{n.pinned && "• "}{n.title || "Ohne Titel"}</h4><p>{n.body}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

function DateApp() {
  const { api } = useSM();
  const [items, setItems] = useState(null);
  const [form, setForm] = useState({ title: "", date: "", time: "" });
  const load = useCallback(() => api.call("events/list").then((r) => setItems(r?.items || [])).catch(() => setItems([])), [api]);
  useEffect(() => { load(); setForm((f) => ({ ...f, date: new Date().toISOString().slice(0, 10) })); }, [load]);
  const add = async () => { if (!form.title.trim()) return; await api.call("events/save", form); setForm({ ...form, title: "", time: "" }); load(); };
  return (
    <div className="page-pad sm-readable" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="card" style={{ maxWidth: "none", padding: 14 }}>
        <input className="field" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Neuer Termin" />
        <div style={{ display: "flex", gap: 8 }}>
          <input className="field" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
          <input className="field" type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} />
          <button className="btn dark" onClick={add}>Hinzufügen</button>
        </div>
      </div>
      {items && !items.length && <div className="empty"><Icon name="calendar" size={40} stroke={1.2} /><p>Keine Termine.</p></div>}
      {items?.length > 0 && (
        <div className="group-body">
          {items.map((e) => (
            <div key={e.id} className="row">
              <span className="ico pink"><Icon name="calendar" size={16} /></span>
              <span className="grow"><div>{e.title}</div><div className="sub">{new Date(e.date + "T12:00").toLocaleDateString("de-DE", { weekday: "long", day: "numeric", month: "long" })}{e.time ? ` · ${e.time} Uhr` : ""}</div></span>
              <button className="icon-btn" onClick={async () => { await api.call("events/delete", { id: e.id }); load(); }} aria-label="Löschen"><Icon name="trash" size={18} /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CloudApp() {
  const { api, toast } = useSM();
  const [data, setData] = useState(null);
  const fileRef = useRef(null);
  const load = useCallback(() => api.call("cloud/list").then(setData).catch((e) => setData({ items: [], error: e.message })), [api]);
  useEffect(() => { load(); }, [load]);
  const upload = async (files) => { for (const f of Array.from(files || [])) { try { await api.upload(f, { save: true }); toast("Hochgeladen"); } catch (e) { toast(e.message); } } load(); };
  const open = async (f) => { try { const r = await api.call("files/sign", { file_id: f.id }); if (r?.url) window.open(r.url, "_blank", "noopener"); } catch (e) { toast(e.message); } };
  const used = data?.used_bytes || 0;
  const limit = data?.limit_mb;
  return (
    <div className="page-pad sm-readable" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <input ref={fileRef} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <button className="btn dark" onClick={() => fileRef.current?.click()}><Icon name="plus" size={18} />Hochladen</button>
        {limit && <span style={{ color: "var(--ink2)", fontSize: ".9em" }}>{(used / 1048576).toFixed(1).replace(".", ",")} MB von {limit >= 1024 ? `${limit / 1024} GB` : `${limit} MB`}</span>}
      </div>
      {data?.error && <div className="banner" style={{ margin: 0 }}>{data.error}</div>}
      {data && !data.items?.length && <div className="empty"><Icon name="cloud" size={40} stroke={1.2} /><p>Noch keine Dateien.</p></div>}
      {data?.items?.length > 0 && (
        <div className="group-body">
          {data.items.map((f) => (
            <button key={f.id} className="row" onClick={() => open(f)}>
              <span className="ico"><Icon name="doc" size={16} /></span>
              <span className="grow"><div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</div><div className="sub">{f.folder ? `${f.folder} · ` : ""}{ago(f.created_date)}</div></span>
              <Icon name="download" size={18} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ================= Einstellungen =================

const VOICES = [["river", "River – ruhig"], ["honey", "Honey – warm"], ["sunny", "Sunny – lebhaft"], ["storm", "Storm – kräftig"], ["spark", "Spark – energisch"]];

export function SettingsPage() {
  const { api, me, refreshMe, openPaywall, onLogout, toast, wide } = useSM();
  const [showCosts, setShowCosts] = useState(false);
  const [mem, setMem] = useState(null);
  const [code, setCode] = useState("");
  const [codeMsg, setCodeMsg] = useState(null);
  const u = me?.user || {};
  const day = me?.usage?.units_day || {};
  const week = me?.usage?.units_week || {};
  const update = async (patch) => { try { await api.call("me/update", patch); refreshMe(); } catch (e) { toast(e.message); } };
  const redeem = async () => {
    const c = code.trim().toUpperCase();
    if (c.length < 4) return;
    setCodeMsg(null);
    try {
      const info = await api.call("invite/info", { code: c }).catch(() => null);
      const r = await api.call(info?.valid ? "invite/redeem" : "code/redeem", { code: c });
      setCodeMsg(r?.message || "Eingelöst.");
      setCode("");
      refreshMe();
    } catch (e) { setCodeMsg(e.message); }
  };
  const exportData = async () => { try { const r = await api.call("me/export"); if (r?.url) window.open(r.url, "_blank", "noopener"); } catch (e) { toast(e.message); } };
  const meter = (x) => (x.limit ? Math.min(100, (100 * (x.used || 0)) / x.limit) : 0);
  const name = u.full_name || u.display_name || "Konto";
  return (
    <div className="sm-scroll list-page">
      <Header title="Einstellungen" />
      <div className="page-pad sm-readable">
        <div className="group"><div className="group-body">
          <div className="row" style={{ padding: 16 }}>
            <span className="avatar" style={{ width: 56, height: 56, fontSize: 22 }}>{name.split(" ").map((s) => s[0]).slice(0, 2).join("")}</span>
            <span className="grow"><div style={{ fontSize: "1.15em", fontWeight: 300 }}>{name}</div><div className="sub">{u.email}</div></span>
            <span className="plan-tag">{me?.account?.plan_label || "Free"}</span>
          </div>
        </div></div>

        <div className="group">
          <div className="group-title">Einheiten</div>
          <div className="group-body">
            <div className="row" style={{ flexDirection: "column", alignItems: "stretch", gap: 8, padding: "14px 16px" }}>
              <div style={{ display: "flex" }}><span>Heute</span><span className="v" style={{ marginLeft: "auto" }}>{Math.round(day.used || 0)} von {Math.round(day.limit || 0)}</span></div>
              <div className="meter"><i style={{ width: `${meter(day)}%` }} /></div>
              <div style={{ display: "flex", marginTop: 6 }}><span>Diese Woche</span><span className="v" style={{ marginLeft: "auto" }}>{Math.round(week.used || 0)} von {Math.round(week.limit || 0)}</span></div>
              <div className="meter"><i style={{ width: `${meter(week)}%` }} /></div>
            </div>
            <button className="row" onClick={openPaywall}><span className="ico pink"><Icon name="crown" size={16} /></span><span className="grow">Mehr StrawMind</span><Icon name="chevronRight" size={16} /></button>
            <button className="row" onClick={() => setShowCosts(!showCosts)}><span className="ico"><Icon name="gauge" size={16} /></span><span className="grow">Was kostet was</span><Icon name={showCosts ? "chevronDown" : "chevronRight"} size={16} /></button>
            {showCosts && (me?.units?.rows || []).map((r, i) => (
              <div key={i} className="row" style={{ fontSize: ".92em" }}><span className="grow"><span className="sub">{r.group}</span><div>{r.label}</div></span><span className="v">{r.note || `${r.units} E`}</span></div>
            ))}
          </div>
          <div className="group-title" style={{ padding: "6px 16px 0" }}>Jede Aktion kostet Einheiten – je nach Aufwand. Das Wochenlimit sind vier Tageslimits.</div>
        </div>

        <div className="group">
          <div className="group-title">KI</div>
          <div className="group-body">
            <div className="row"><span className="ico"><Icon name="brain" size={16} /></span><span className="grow">KI darf sich Dinge merken</span><button className={"toggle" + (u.memory_enabled !== false ? " on" : "")} onClick={() => update({ memory_enabled: u.memory_enabled === false })} aria-label="Gedächtnis" /></div>
            <button className="row" onClick={async () => { if (mem) { setMem(null); return; } try { const r = await api.call("memory/list"); setMem(r?.items || []); } catch { setMem([]); } }}><span className="ico"><Icon name="note" size={16} /></span><span className="grow">Gedächtnis ansehen</span><Icon name={mem ? "chevronDown" : "chevronRight"} size={16} /></button>
            {mem && (mem.length ? mem.map((m) => (
              <div key={m.id} className="row" style={{ fontSize: ".92em" }}><span className="grow">{m.text}</span><button className="icon-btn" onClick={async () => { await api.call("memory/delete", { id: m.id }); setMem(mem.filter((x) => x.id !== m.id)); }} aria-label="Vergessen"><Icon name="trash" size={16} /></button></div>
            )) : <div className="row sub">Noch nichts gemerkt.</div>)}
            <div className="row"><span className="ico"><Icon name="wave" size={16} /></span><span className="grow">Stimme</span>
              <select className="field" style={{ width: "auto", padding: "6px 10px" }} value={u.voice || "river"} onChange={(e) => update({ voice: e.target.value })}>{VOICES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            </div>
            <div className="row"><span className="ico"><Icon name="child" size={16} /></span><span className="grow">Kindermodus<div className="sub">Einfache Sprache, keine Videos, keine Web-Recherche, kein Agent.</div></span><button className={"toggle" + (u.kids_mode ? " on" : "")} onClick={() => { if (u.kids_mode || window.confirm("Kindermodus einschalten?")) update({ kids_mode: !u.kids_mode }); }} aria-label="Kindermodus" /></div>
          </div>
        </div>

        <div className="group">
          <div className="group-title">Code einlösen</div>
          <div className="group-body"><div className="row">
            <input className="field" style={{ flex: 1 }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="Aktions- oder Einladungscode" autoCapitalize="characters" />
            <button className="btn dark" disabled={code.trim().length < 4} onClick={redeem}>Einlösen</button>
          </div>{codeMsg && <div className="row sub">{codeMsg}</div>}</div>
        </div>

        {wide && (
          <div className="group">
            <div className="group-title">Tastatur</div>
            <div className="group-body">
              {[["Neuer Chat", "Strg/⌘ K"], ["Chat, Agent, Apps, Einstellungen", "Strg/⌘ 1–4"], ["Seitenleiste ein/aus", "Strg/⌘ ⇧ S"], ["Sprachmodus", "Strg/⌘ ⇧ V"], ["Senden / neue Zeile", "↩ / ⇧ ↩"]].map(([a, b]) => (
                <div key={a} className="row"><span className="ico"><Icon name="keyboard" size={16} /></span><span className="grow">{a}</span><span className="v">{b}</span></div>
              ))}
            </div>
          </div>
        )}

        <div className="group">
          <div className="group-title">Konto</div>
          <div className="group-body">
            <a className="row" href="/mfa"><span className="ico"><Icon name="shield" size={16} /></span><span className="grow">Zwei-Faktor-Anmeldung</span><Icon name="chevronRight" size={16} /></a>
            <button className="row" onClick={exportData}><span className="ico"><Icon name="download" size={16} /></span><span className="grow">Meine Daten exportieren</span></button>
            <a className="row" href="strawmind://"><span className="ico"><Icon name="app" size={16} /></span><span className="grow">StrawMind-App öffnen</span><Icon name="chevronRight" size={16} /></a>
            <button className="row" onClick={onLogout}><span className="ico dark"><Icon name="logout" size={16} /></span><span className="grow">Abmelden</span></button>
          </div>
        </div>

        <div className="group">
          <div className="group-body">
            <a className="row" href="/datenschutz"><span className="grow">Datenschutz</span><Icon name="chevronRight" size={16} /></a>
            <a className="row" href="/impressum"><span className="grow">Impressum</span><Icon name="chevronRight" size={16} /></a>
            <a className="row" href="/support"><span className="grow">Hilfe</span><Icon name="chevronRight" size={16} /></a>
          </div>
        </div>
      </div>
    </div>
  );
}

// ================= Abo =================

const PLANS = [
  { id: "plus", title: "Plus", icon: "star", grad: "linear-gradient(135deg,#FF7DCE,#FF69C5)", points: ["85 Einheiten pro Tag · 340 pro Woche", "StrawMind Pro freigeschaltet", "Videos und Sprachausgabe", "5 eigene Widgets", "3 Agenten gleichzeitig", "1 GB Cloud"] },
  { id: "pro", title: "Pro", icon: "crown", grad: "linear-gradient(135deg,#FF30B9,#FF009E)", points: ["170 Einheiten pro Tag · 680 pro Woche", "StrawMind Ultra (stärkstes Modell)", "Musik und Podcasts", "20 eigene Widgets", "10 Agenten gleichzeitig", "5 GB Cloud"] },
  { id: "business", title: "Business", icon: "building", grad: "linear-gradient(135deg,#FF16A6,#E5007F)", points: ["490 Einheiten pro Tag · 1.960 pro Woche", "Alle Modellstufen", "100 eigene Widgets", "25 Agenten gleichzeitig", "Einladungen für dein Team", "20 GB Cloud"] },
];

const isApple = () => typeof navigator !== "undefined" && /iPhone|iPad|Macintosh|Mac OS X/.test(navigator.userAgent);

export function Paywall({ onClose }) {
  const { me, toast } = useSM();
  const [yearly, setYearly] = useState(true);
  useEffect(() => { const k = (e) => e.key === "Escape" && onClose(); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, [onClose]);
  const current = me?.account?.plan;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet wide" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Mehr StrawMind">
        <button className="sheet-close glass tap" onClick={onClose} aria-label="Schließen"><Icon name="close" /></button>
        <div className="sm-scroll" style={{ padding: "22px 20px 26px" }}>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, textAlign: "center", marginBottom: 28 }}>
            <Logo width={150} />
            <h2 style={{ margin: 0, fontSize: "calc(34px * var(--k))", fontWeight: 200, letterSpacing: "-.5px" }}>Mehr StrawMind</h2>
            <div style={{ color: "var(--ink2)" }}>Aktuell: {me?.account?.plan_label || "Free"}</div>
            <div className="seg" style={{ marginTop: 6 }}>
              <button className={!yearly ? "on" : ""} onClick={() => setYearly(false)}>Monatlich</button>
              <button className={yearly ? "on" : ""} onClick={() => setYearly(true)}>Jährlich</button>
            </div>
          </div>
          <div className="plans">
            {PLANS.map((p) => (
              <div key={p.id} className={"plan" + (p.id === "pro" ? " rec" : "")}>
                {p.id === "pro" && <span className="rec-badge"><Icon name="sparkle" size={13} stroke={1.8} />Empfohlen</span>}
                <div className="ph">
                  <span className="sym" style={{ background: p.grad }}><Icon name={p.icon} size={22} stroke={1.7} /></span>
                  <span className="name">{p.title}</span>
                  {current === p.id && <span className="active">Aktiv</span>}
                </div>
                <ul>{p.points.map((x) => <li key={x}><Icon name="check" size={16} />{x}</li>)}</ul>
                {current !== p.id && (
                  <button className={"btn full " + (p.id === "pro" ? "pink" : "dark")} onClick={() => { if (isApple()) window.location.href = "strawmind://settings"; else toast("Abos schließt du in der iPhone- oder iPad-App ab."); }}>
                    {p.title} {yearly ? "jährlich" : "monatlich"} wählen
                  </button>
                )}
              </div>
            ))}
          </div>
          <p style={{ textAlign: "center", color: "var(--ink2)", fontSize: ".85em", marginTop: 18 }}>
            Abos schließt du in der StrawMind-App für iPhone und iPad ab (Zahlung über deine Apple-ID). Sie gelten sofort auch hier im Browser. Codes und Einladungen löst du in den Einstellungen ein.
          </p>
        </div>
      </div>
    </div>
  );
}

// ================= Zustimmung =================

export function ConsentGate() {
  const { api, refreshMe } = useSM();
  const [busy, setBusy] = useState(false);
  return (
    <div className="welcome" style={{ maxWidth: 560, margin: "0 auto", gap: 14 }}>
      <Logo />
      <h1>Bevor es losgeht</h1>
      <p>StrawMind schickt deine Nachrichten an KI-Dienste (z. B. OpenAI, Anthropic, Google), um zu antworten. Details stehen im <a href="/datenschutz" className="md-link">Datenschutz</a>.</p>
      <button className="btn dark" disabled={busy} onClick={async () => { setBusy(true); try { await api.call("me/consent", { accepted: true }); await refreshMe(); } catch { /* erneut */ } setBusy(false); }}>Zustimmen und starten</button>
    </div>
  );
}
