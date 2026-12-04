import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./icons";
import { Logo } from "./logo";
import { ChatPage } from "./chat";
import { AgentPage, AppsPage, SettingsPage, Paywall, ConsentGate } from "./pages";
import { TIERS } from "./demo";

// StrawMind im Browser: gleiche Bereiche wie die App (Chat, Agent, Apps, Einstellungen).
// Handy: Leiste unten aus Liquid Glass. iPad, Laptop, PC: feste Seitenleiste links als eigener Bereich.

const SMContext = createContext(null);
export const useSM = () => useContext(SMContext);

export const TABS = [
  { id: "chat", title: "Chat", icon: "chat" },
  { id: "agent", title: "Agent", icon: "agent" },
  { id: "apps", title: "Apps", icon: "apps" },
  { id: "settings", title: "Einstellungen", icon: "settings" },
];

function useMedia(query) {
  const [m, setM] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setM(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return m;
}

function parseHash() {
  const h = (typeof window !== "undefined" ? window.location.hash : "").replace(/^#\/?/, "");
  const [tab, id] = h.split("/");
  return { tab: TABS.some((t) => t.id === tab) ? tab : "chat", id: id ? decodeURIComponent(id) : null };
}

export function StrawMindWeb({ api, onLogout, startChat = null, demoVoice = null, startPaywall = false }) {
  const wide = useMedia("(min-width: 760px)");
  const [me, setMe] = useState(null);
  const [meError, setMeError] = useState(null);
  const initial = useRef(null);
  if (initial.current === null) initial.current = typeof window === "undefined" ? { tab: "chat", id: null } : parseHash();
  const [tab, setTabState] = useState(initial.current.tab);
  const [chatId, setChatId] = useState(initial.current.tab === "chat" ? initial.current.id || startChat : startChat);
  const [chatKey, setChatKey] = useState(0);
  const [subId, setSubId] = useState(initial.current.tab !== "chat" ? initial.current.id : null);
  const [sideOpen, setSideOpen] = useState(true);
  const [paywall, setPaywall] = useState(startPaywall);
  const [voiceReq, setVoiceReq] = useState(0);
  const [toastText, setToastText] = useState(null);
  const [historyVersion, setHistoryVersion] = useState(0);
  const toastTimer = useRef(null);

  const refreshMe = useCallback(async () => {
    try { setMe(await api.call("me")); setMeError(null); } catch (e) { setMeError(e.message || "Konto konnte nicht geladen werden."); }
  }, [api]);

  useEffect(() => { refreshMe(); }, [refreshMe]);
  useEffect(() => {
    const on = () => {
      const p = parseHash();
      setTabState(p.tab);
      if (p.tab === "chat") { if (p.id !== null) setChatId(p.id); } else setSubId(p.id);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  // Adresse mitführen, damit Neuladen an derselben Stelle landet.
  useEffect(() => {
    const id = tab === "chat" ? chatId : subId;
    const target = `#/${tab}${id ? "/" + encodeURIComponent(id) : ""}`;
    if (window.location.hash !== target) window.history.replaceState(null, "", target);
  }, [tab, chatId, subId]);

  const toast = useCallback((t) => {
    setToastText(t);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastText(null), 2400);
  }, []);

  const tiers = me?.tiers || TIERS;
  const ctx = useMemo(() => ({
    api, me, refreshMe, wide, tiers,
    defaultTier: me?.default_tier || "standard",
    tier: (id) => tiers.find((t) => t.id === (id || me?.default_tier || "standard")) || tiers[2] || TIERS[2],
    tab, setTab: (t) => { setTabState(t); if (t !== "chat") setSubId(null); },
    chatId, chatKey,
    openChat: (id) => { setChatId(id); setTabState("chat"); },
    newChat: () => { setChatId(null); setChatKey((k) => k + 1); setTabState("chat"); },
    reloadChat: (id) => { setChatId(id); setChatKey((k) => k + 1); },
    subId, setSubId,
    openPaywall: () => setPaywall(true),
    openVoice: () => { setTabState("chat"); setVoiceReq(Date.now()); },
    voiceReq,
    historyVersion, bumpHistory: () => setHistoryVersion((v) => v + 1),
    toast, onLogout, demoVoice,
    device: wide ? (typeof navigator !== "undefined" && navigator.maxTouchPoints > 1 ? "tablet" : "computer") : "phone",
  }), [api, me, refreshMe, wide, tiers, tab, chatId, chatKey, subId, voiceReq, historyVersion, toast, onLogout, demoVoice]);

  // Tastaturkürzel wie auf dem iPad: Strg/⌘+K neuer Chat, Strg/⌘+1–4 Bereiche, Strg/⌘+⇧+S Seitenleiste.
  useEffect(() => {
    const on = (e) => {
      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;
      if (e.key.toLowerCase() === "k" && !e.shiftKey) { e.preventDefault(); ctx.newChat(); }
      if (["1", "2", "3", "4"].includes(e.key)) { e.preventDefault(); ctx.setTab(TABS[Number(e.key) - 1].id); }
      if (e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); setSideOpen((v) => !v); }
      if (e.shiftKey && e.key.toLowerCase() === "v") { e.preventDefault(); ctx.openVoice(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [ctx]);

  if (meError && !me) {
    return (
      <div className="sm"><div className="sm-root" style={{ alignItems: "center", justifyContent: "center" }}>
        <div className="empty"><Logo width={150} /><p>{meError}</p><button className="btn dark" onClick={refreshMe}>Erneut versuchen</button></div>
      </div></div>
    );
  }

  const needsConsent = me && !api.demo && !me.user?.ai_consent_at;

  return (
    <SMContext.Provider value={ctx}>
      <div className="sm">
        <div className="sm-root">
          {wide && <Sidebar open={sideOpen} onClose={() => setSideOpen(false)} />}
          <main className="sm-main">
            {wide && !sideOpen && (
              <button className="side-open glass tap" onClick={() => setSideOpen(true)} aria-label="Seitenleiste einblenden"><Icon name="sidebar" /></button>
            )}
            {needsConsent ? <ConsentGate /> : (
              <>
                <Page id="chat" tab={tab}><ChatPage key={`${chatId || "neu"}|${chatKey}`} chatId={chatId} sideOpen={!wide || sideOpen} /></Page>
                <Page id="agent" tab={tab}><AgentPage /></Page>
                <Page id="apps" tab={tab}><AppsPage /></Page>
                <Page id="settings" tab={tab}><SettingsPage /></Page>
              </>
            )}
            {!wide && <TabBar />}
          </main>
        </div>
        {paywall && <Paywall onClose={() => setPaywall(false)} />}
        {toastText && <div className="toast glass">{toastText}</div>}
      </div>
    </SMContext.Provider>
  );
}

/** Bereiche bleiben nach dem ersten Öffnen erhalten (wie in der App), nur der aktive ist sichtbar. */
function Page({ id, tab, children }) {
  const [seen, setSeen] = useState(id === tab);
  useEffect(() => { if (id === tab) setSeen(true); }, [id, tab]);
  if (!seen) return null;
  return <div className="sm-page" style={id === tab ? undefined : { display: "none" }} aria-hidden={id !== tab}>{children}</div>;
}

function TabBar() {
  const { tab, setTab, me } = useSM();
  const badges = { settings: me?.unread_notifications || 0 };
  return (
    <nav className="sm-tabbar glass" aria-label="Bereiche">
      {TABS.map((t) => (
        <button key={t.id} className={"tab" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}>
          <Icon name={t.icon} size={23} stroke={tab === t.id ? 1.6 : 1.3} />
          <span>{t.title}</span>
          {badges[t.id] > 0 && <i className="dot" />}
        </button>
      ))}
    </nav>
  );
}

// ---------------- Seitenleiste ----------------

export function useHistory() {
  const { api, historyVersion, chatId } = useSM();
  const [chats, setChats] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const load = useCallback(async () => {
    try {
      const [c, p] = await Promise.all([api.call("chats/list", { limit: 200 }), api.call("projects/list").catch(() => ({ items: [] }))]);
      setChats(c?.items || []);
      setProjects(p?.items || []);
    } catch { /* still */ }
    setLoaded(true);
  }, [api]);
  useEffect(() => { load(); }, [load, historyVersion, chatId]);
  const update = async (c, patch) => {
    setChats((list) => list.map((x) => (x.id === c.id ? { ...x, ...patch } : x)));
    try { await api.call("chats/update", { id: c.id, ...patch }); } catch { load(); }
  };
  const remove = async (c) => {
    setChats((list) => list.filter((x) => x.id !== c.id));
    try { await api.call("chats/delete", { id: c.id }); } catch { load(); }
  };
  return { chats, projects, loaded, update, remove, reload: load };
}

export function groupChats(chats, project, query) {
  const q = query.trim().toLowerCase();
  const list = chats.filter((c) => (!project || c.project_id === project) && (!q || [c.title, c.last_preview, c.summary].some((s) => (s || "").toLowerCase().includes(q))));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups = [["Angeheftet", []], ["Heute", []], ["Gestern", []], ["Diese Woche", []], ["Dieser Monat", []], ["Älter", []]];
  for (const c of [...list].sort((a, b) => new Date(b.updated_date || b.created_date || 0) - new Date(a.updated_date || a.created_date || 0))) {
    const t = new Date(c.updated_date || c.created_date || 0).getTime();
    let i;
    if (c.pinned) i = 0;
    else if (t >= today) i = 1;
    else if (t >= today - 86400000) i = 2;
    else if (now - t < 7 * 86400000) i = 3;
    else if (now - t < 31 * 86400000) i = 4;
    else i = 5;
    groups[i][1].push(c);
  }
  return groups.filter((g) => g[1].length);
}

export function HistoryList({ onPick, compact = false }) {
  const { chatId, tab, newChat } = useSM();
  const { chats, projects, loaded, update, remove } = useHistory();
  const [project, setProject] = useState(null);
  const [query, setQuery] = useState("");
  const [menu, setMenu] = useState(null);
  const groups = groupChats(chats, project, query);
  return (
    <>
      <label className="side-search">
        <Icon name="search" size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chats durchsuchen" aria-label="Chats durchsuchen" />
        {query && <button onClick={() => setQuery("")} aria-label="Suche leeren"><Icon name="close" size={16} /></button>}
      </label>
      {projects.length > 0 && (
        <div className="pills">
          <button className={"pill" + (!project ? " on" : "")} onClick={() => setProject(null)}><Icon name="folder" size={16} />Alle</button>
          {projects.map((p) => (
            <button key={p.id} className={"pill" + (project === p.id ? " on" : "")} onClick={() => setProject(p.id)}>
              <Icon name={p.symbol === "graduationcap" ? "note" : p.symbol === "sparkles" ? "sparkle" : "folder"} size={16} />{p.name}
            </button>
          ))}
        </div>
      )}
      {loaded && !groups.length && <p className="hist-group">{query ? "Nichts gefunden." : "Noch keine Chats."}</p>}
      {groups.map(([title, items]) => (
        <div key={title}>
          <div className="hist-group">{title}</div>
          {items.map((c) => (
            <div key={c.id} style={{ position: "relative" }}>
              <button
                className={"hist-row" + (tab === "chat" && chatId === c.id ? " on" : "")}
                onClick={() => onPick(c.id)}
                onContextMenu={(e) => { e.preventDefault(); setMenu(menu === c.id ? null : c.id); }}
              >
                <div className="t">{c.pinned && <Icon name="pin" size={13} className="pin" />}<span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{c.title || "Neuer Chat"}</span></div>
                {!compact && (c.summary || c.last_preview) && <div className="s">{c.summary || c.last_preview}</div>}
              </button>
              {menu === c.id && (
                <div className="menu glass down" style={{ left: 12, right: "auto", minWidth: 220 }} onMouseLeave={() => setMenu(null)}>
                  <button className="menu-item" onClick={() => { const t = window.prompt("Chat umbenennen", c.title || ""); if (t) update(c, { title: t }); setMenu(null); }}><Icon name="pencil" size={18} /><span className="l">Umbenennen</span></button>
                  <button className="menu-item" onClick={() => { update(c, { pinned: !c.pinned }); setMenu(null); }}><Icon name="pin" size={18} /><span className="l">{c.pinned ? "Lösen" : "Anheften"}</span></button>
                  <button className="menu-item" style={{ color: "var(--berry)" }} onClick={() => { if (chatId === c.id) newChat(); remove(c); setMenu(null); }}><Icon name="trash" size={18} /><span className="l">Löschen</span></button>
                </div>
              )}
            </div>
          ))}
        </div>
      ))}
    </>
  );
}

function Sidebar({ open, onClose }) {
  const { tab, setTab, newChat, openChat, openVoice, me, api } = useSM();
  const day = me?.usage?.units_day;
  const left = day?.limit != null ? Math.max(0, Math.round(day.limit - (day.used || 0))) : null;
  const name = me?.user?.display_name || (me?.user?.full_name || "").split(" ")[0] || "Konto";
  const initials = (me?.user?.full_name || name).split(" ").slice(0, 2).map((s) => s[0] || "").join("").toUpperCase() || "S";
  return (
    <aside className={"sm-side" + (open ? "" : " hidden")} aria-label="Seitenleiste">
      <div className="side-head">
        <Logo width={56} />
        <span className="wordmark">StrawMind</span>
        <button className="icon-btn" onClick={newChat} aria-label="Neuer Chat" title="Neuer Chat (Strg/⌘ K)"><Icon name="compose" /></button>
        <button className="icon-btn" onClick={onClose} aria-label="Seitenleiste ausblenden" title="Seitenleiste (Strg/⌘ ⇧ S)"><Icon name="sidebar" /></button>
      </div>
      <div className="side-scroll">
        {TABS.map((t) => (
          <button key={t.id} className={"nav-row" + (tab === t.id ? " on" : "")} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}>
            <Icon name={t.icon} size={23} stroke={tab === t.id ? 1.6 : 1.3} />
            {t.title}
            {t.id === "settings" && me?.unread_notifications > 0 && <span className="badge">{me.unread_notifications}</span>}
          </button>
        ))}
        <button className="nav-row" onClick={openVoice}><Icon name="wave" size={23} stroke={1.3} />Sprachmodus</button>
        <div className="side-label"><span>Verlauf</span></div>
        <HistoryList onPick={openChat} />
      </div>
      <button className="account" onClick={() => setTab("settings")}>
        <span className="avatar">{initials}</span>
        <span style={{ minWidth: 0 }}>
          <div className="n">{api.demo ? "Alex" : name}</div>
          <div className="u">{left != null ? `Heute noch ${left} von ${Math.round(day.limit)} Einheiten` : "Einheiten"}</div>
        </span>
        <span className="plan-tag">{me?.account?.plan_label || "Free"}</span>
      </button>
    </aside>
  );
}
