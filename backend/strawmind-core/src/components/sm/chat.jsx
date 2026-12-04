import { useCallback, useEffect, useRef, useState } from "react";
import { Icon, TIER_ICON } from "./icons";
import { Logo } from "./logo";
import { Markdown, speakable } from "./markdown";
import { useSM, HistoryList } from "./StrawMindWeb";
import { WidgetView, parseSpec } from "./widget";
import { VoiceMode } from "./voice";

const MODES = [
  { id: "auto", title: "Chat", icon: "chat" },
  { id: "image", title: "Bild", icon: "image" },
  { id: "video", title: "Video", icon: "film", flag: "video" },
];

const greeting = () => {
  const h = new Date().getHours();
  return h < 5 ? "Gute Nacht" : h < 11 ? "Guten Morgen" : h < 17 ? "Hallo" : h < 22 ? "Guten Abend" : "Gute Nacht";
};

/** Ein Chat: Nachrichten laden, senden mit Streaming (gleiche Ereignisse wie in der App). */
export function useChatSession(initialId) {
  const { api, device, me, refreshMe, bumpHistory } = useSM();
  const [chatId, setChatId] = useState(initialId);
  const [title, setTitle] = useState("Neuer Chat");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(!!initialId);
  const [sending, setSending] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [liveTools, setLiveTools] = useState([]);
  const [liveCards, setLiveCards] = useState([]);
  const [error, setError] = useState(null);
  const [limitHit, setLimitHit] = useState(false);
  const ctrl = useRef(null);
  const streamRef = useRef("");
  const sendingRef = useRef(false);
  const idRef = useRef(initialId);

  useEffect(() => {
    if (!initialId) return;
    let off = false;
    (async () => {
      try {
        const r = await api.call("chats/get", { id: initialId });
        if (off) return;
        setMessages(r?.chat?.messages || []);
        setTitle(r?.chat?.title || "Chat");
      } catch (e) { if (!off) setError(e.message); }
      if (!off) setLoading(false);
    })();
    return () => { off = true; };
  }, [api, initialId]);

  const send = useCallback(async ({ text, mode = "auto", tier = "", style = "", attachments = [] }) => {
    const t = (text || "").trim();
    if (sendingRef.current || (!t && !attachments.length)) return null;
    const userMsg = { id: `local-${Date.now()}`, role: "user", text: t, attachments, mode, created: new Date().toISOString() };
    setMessages((m) => [...m, userMsg]);
    setError(null); setLimitHit(false); setLiveTools([]); setLiveCards([]); setStreamText("");
    streamRef.current = "";
    sendingRef.current = true;
    setSending(true);
    const body = { text: t, mode, device, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone, attachments: attachments.map((a) => ({ name: a.name, kind: a.kind || "file", file_uri: a.file_uri || "", url: a.url || "" })) };
    if (idRef.current) body.chat_id = idRef.current;
    if (tier) body.tier = tier;
    if (style) body.style = style;
    if (me?.user?.voice) body.voice = me.user.voice;
    const c = new AbortController();
    ctrl.current = c;
    let final = null;
    let failure = null;
    const cards = [];
    const tools = [];
    try {
      for await (const ev of api.stream("chat/send", body, c.signal)) {
        const d = ev.data || {};
        if (ev.event === "start") {
          if (d.chat_id) { idRef.current = d.chat_id; setChatId(d.chat_id); }
        } else if (ev.event === "delta") {
          streamRef.current += d.text || "";
          setStreamText(streamRef.current);
        } else if (ev.event === "tool") {
          const tool = { id: d.id || String(tools.length), label: d.label || "Werkzeug", status: d.status || "running" };
          const i = tools.findIndex((x) => x.id === tool.id);
          if (i >= 0) tools[i] = tool; else tools.push(tool);
          setLiveTools([...tools]);
        } else if (ev.event === "card") {
          cards.push(d.card);
          setLiveCards([...cards]);
        } else if (ev.event === "error") {
          failure = d.error || "Fehler";
          setError(failure);
          setLimitHit(d.code === "limit");
        } else if (ev.event === "done") {
          final = d.message || null;
          if (d.chat?.title) setTitle(d.chat.title);
        }
      }
    } catch (e) {
      if (e.name !== "AbortError") { failure = e.message || "Verbindung unterbrochen. Bitte versuche es erneut."; setError(failure); setLimitHit(!!e.isLimit); }
    }
    if (final) setMessages((m) => [...m, final]);
    else if (streamRef.current || cards.length) setMessages((m) => [...m, { id: `a-${Date.now()}`, role: "assistant", text: streamRef.current, cards, tools: tools.map((x) => ({ label: x.label, ok: x.status !== "error" })) }]);
    setStreamText(""); setLiveTools([]); setLiveCards([]);
    sendingRef.current = false;
    setSending(false);
    ctrl.current = null;
    bumpHistory();
    refreshMe();
    return { message: final, error: failure };
  }, [api, device, me, refreshMe, bumpHistory]);

  const stop = useCallback(() => { ctrl.current?.abort(); }, []);

  return { chatId, title, messages, setMessages, loading, sending, streamText, liveTools, liveCards, error, setError, limitHit, send, stop, streamRef, sendingRef };
}

export function ChatPage({ chatId: initialId, sideOpen }) {
  const sm = useSM();
  const { me, wide, newChat, openChat, openPaywall, voiceReq, reloadChat, api } = sm;
  const s = useChatSession(initialId);
  const [input, setInput] = useState("");
  const [mode, setMode] = useState("auto");
  const [tier, setTier] = useState(() => { try { return localStorage.getItem("sm.tier") || ""; } catch { return ""; } });
  const [atts, setAtts] = useState([]);
  const [uploading, setUploading] = useState(0);
  const [showHistory, setShowHistory] = useState(false);
  const [voice, setVoice] = useState(!!sm.demoVoice);
  const opened = useRef(voiceReq);
  const listRef = useRef(null);

  useEffect(() => { try { localStorage.setItem("sm.tier", tier); } catch { /* privat */ } }, [tier]);
  useEffect(() => {
    const on = (e) => setInput(e.detail || "");
    window.addEventListener("sm-prefill", on);
    return () => window.removeEventListener("sm-prefill", on);
  }, []);
  useEffect(() => { if (voiceReq && voiceReq !== opened.current) { opened.current = voiceReq; setVoice(true); } }, [voiceReq]);
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [s.messages.length, s.sending, Math.floor(s.streamText.length / 60)]);

  const send = async (style = "") => {
    const text = input;
    if (!text.trim() && !atts.length) return;
    setInput("");
    const a = atts;
    setAtts([]);
    await s.send({ text, mode, tier, style, attachments: a });
  };

  const attach = async (files) => {
    for (const f of Array.from(files || []).slice(0, 4)) {
      setUploading((n) => n + 1);
      try {
        const r = await api.upload(f);
        setAtts((list) => [...list, { name: f.name, kind: r.kind || (f.type.startsWith("image/") ? "image" : "file"), url: r.url, file_uri: r.file_uri }]);
      } catch (e) { s.setError(e.message); }
      setUploading((n) => n - 1);
    }
  };

  const name = api.demo ? "" : (me?.user?.display_name || (me?.user?.full_name || "").split(" ")[0] || "");
  const empty = !s.messages.length && !s.sending && !s.loading;

  return (
    <>
      <div className="sm-glow" />
      <div className="topbar">
        {!wide && <button className="round" onClick={() => setShowHistory(true)} aria-label="Verlauf"><Icon name="menu" /></button>}
        {wide && !sideOpen && <span style={{ width: 56 }} />}
        <div className="title">{empty ? "" : s.title}</div>
        {!empty && <button className="round" onClick={newChat} aria-label="Neuer Chat"><Icon name="compose" /></button>}
        {empty && !wide && <span style={{ width: 40 }} />}
      </div>
      {empty ? (
        <div className="welcome">
          <Logo />
          <h1>{name ? `${greeting()}, ${name}` : greeting()}</h1>
          <p>{me?.user?.kids_mode ? "Was möchtest du heute wissen?" : "Wie kann ich dir helfen?"}</p>
        </div>
      ) : (
        <div className="sm-scroll fade-edges" ref={listRef}>
          <div className="msgs sm-readable">
            {s.messages.map((m, i) => (
              <Message key={m.id || i} m={m} last={i === s.messages.length - 1} onRegenerate={() => {
                const lastUser = [...s.messages].reverse().find((x) => x.role === "user");
                if (lastUser) s.send({ text: lastUser.text, mode, tier });
              }} onEdit={(t) => setInput(t)} />
            ))}
            {s.sending && <LiveAnswer s={s} tierLabel={sm.tier(tier).label} />}
          </div>
        </div>
      )}
      <div className="sm-readable" style={{ position: "relative", zIndex: 4 }}>
        {s.error && (
          <div className={"banner" + (s.limitHit ? " warn" : "")}>
            <Icon name="info" size={18} /><span>{s.error}</span>
            {s.limitHit && <button onClick={openPaywall}>Pläne</button>}
          </div>
        )}
        <Composer
          input={input} setInput={setInput} mode={mode} setMode={setMode} tier={tier} setTier={setTier}
          atts={atts} setAtts={setAtts} uploading={uploading} onFiles={attach}
          sending={s.sending} onSend={send} onStop={s.stop} onVoice={() => setVoice(true)}
        />
      </div>
      {showHistory && !wide && (
        <div className="sheet-back" onClick={() => setShowHistory(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} style={{ height: "85%" }}>
            <div className="topbar"><span style={{ width: 40 }} /><div className="title">Verlauf</div><button className="round" onClick={() => setShowHistory(false)} aria-label="Schließen"><Icon name="close" /></button></div>
            <div className="sm-scroll" style={{ padding: "0 12px 20px" }}>
              <button className="nav-row" onClick={() => { setShowHistory(false); newChat(); }}><Icon name="compose" />Neuer Chat</button>
              <HistoryList onPick={(id) => { setShowHistory(false); openChat(id); }} />
            </div>
          </div>
        </div>
      )}
      {voice && <VoiceMode session={s} tier={tier} setTier={setTier} demoState={sm.demoVoice} onClose={() => { setVoice(false); if (s.chatId && s.chatId !== initialId) reloadChat(s.chatId); }} />}
    </>
  );
}

function LiveAnswer({ s, tierLabel }) {
  const running = [...s.liveTools].reverse().find((t) => t.status === "running");
  return (
    <div className="msg-ai">
      <div className="ans-head live"><Logo width={22} /><span>{tierLabel}</span></div>
      {s.liveTools.length > 0 && <Tools tools={s.liveTools} />}
      {!s.streamText && !s.liveCards.length ? (
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="dots"><i /><i /><i /></div>
          {running && <span style={{ color: "var(--ink2)", fontSize: ".9em" }}>{running.label} …</span>}
        </div>
      ) : s.streamText ? <Markdown text={s.streamText} /> : null}
      {s.liveCards.map((c, i) => <ResultCard key={i} card={c} />)}
    </div>
  );
}

function Tools({ tools }) {
  return (
    <div className="tools">
      {tools.map((t, i) => (
        <span key={t.id || i} className={"tool" + (t.status === "running" ? " run" : "")}>
          <Icon name={t.status === "running" ? "refresh" : t.status === "error" || t.ok === false ? "close" : "check"} size={13} />
          {t.label}
        </span>
      ))}
    </div>
  );
}

function Message({ m, last, onRegenerate, onEdit }) {
  const { tier, toast } = useSM();
  const [speaking, setSpeaking] = useState(false);
  if (m.role === "user") {
    return (
      <div className="msg-user" onDoubleClick={() => onEdit(m.text || "")}>
        {m.attachments?.length > 0 && (
          <div className="att-row">
            {m.attachments.map((a, i) => (a.kind === "image" && a.url ? <img key={i} className="att-img" src={a.url} alt={a.name} /> : <span key={i} className="att-chip"><Icon name="doc" size={14} />{a.name}</span>))}
          </div>
        )}
        {m.text && <div className="bubble">{m.text}</div>}
        {(m.mode === "image" || m.mode === "video") && <span style={{ fontSize: 12, color: "var(--ink3)" }}>{m.mode === "image" ? "Bild" : "Video"}</span>}
      </div>
    );
  }
  const speak = () => {
    if (!("speechSynthesis" in window)) return;
    if (speaking) { window.speechSynthesis.cancel(); setSpeaking(false); return; }
    const u = new SpeechSynthesisUtterance(speakable(m.text));
    u.lang = "de-DE";
    u.onend = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
    setSpeaking(true);
  };
  return (
    <div className="msg-ai">
      <div className="ans-head"><Logo width={22} /><span>{m.tier_label || tier(m.tier).label}</span>{m.units > 0 && <span className="units">· {m.units} E</span>}</div>
      {m.tools?.length > 0 && <Tools tools={m.tools} />}
      {m.text && <Markdown text={m.text} />}
      {(m.cards || []).map((c, i) => <ResultCard key={i} card={c} />)}
      <div className="acts">
        <button onClick={() => { navigator.clipboard?.writeText(m.text || ""); toast("Kopiert"); }} aria-label="Kopieren" title="Kopieren"><Icon name="copy" size={18} /></button>
        <button onClick={speak} aria-label="Vorlesen" title="Vorlesen"><Icon name={speaking ? "stop" : "speaker"} size={18} /></button>
        {navigator.share && <button onClick={() => navigator.share({ text: m.text || "" }).catch(() => {})} aria-label="Teilen" title="Teilen"><Icon name="share" size={18} /></button>}
        {last && <button onClick={onRegenerate} aria-label="Neu antworten" title="Neu antworten"><Icon name="refresh" size={18} /></button>}
      </div>
    </div>
  );
}

// ---------------- Eingabeleiste ----------------

function Composer({ input, setInput, mode, setMode, tier, setTier, atts, setAtts, uploading, onFiles, sending, onSend, onStop, onVoice }) {
  const { me, openPaywall, api } = useSM();
  const fileRef = useRef(null);
  const taRef = useRef(null);
  const [dictating, setDictating] = useState(false);
  const recRef = useRef(null);
  const limits = me?.account?.limits || {};
  const locked = (m) => m.flag === "video" && limits.video === false && !me?.account?.unlimited;
  const canSend = !sending && uploading === 0 && (input.trim() || atts.length);

  useEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 180) + "px";
  }, [input]);

  const dictate = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { alert("Dein Browser kann nicht diktieren. Nutze Safari, Chrome oder Edge."); return; }
    if (dictating) { recRef.current?.stop(); return; }
    const r = new SR();
    r.lang = "de-DE"; r.interimResults = true; r.continuous = true;
    const base = input ? input + " " : "";
    r.onresult = (e) => { let t = ""; for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript; setInput(base + t); };
    r.onend = () => setDictating(false);
    r.onerror = () => setDictating(false);
    recRef.current = r;
    r.start();
    setDictating(true);
  };

  const placeholder = mode === "image" ? "Beschreibe das Bild …" : mode === "video" ? "Beschreibe das Video …" : me?.user?.kids_mode ? "Frag mich etwas …" : "Frag StrawMind";

  return (
    <div className="composer">
      {(atts.length > 0 || uploading > 0) && (
        <div className="atts">
          {atts.map((a, i) => (
            <span key={i} className="att glass">
              {a.kind === "image" && a.url ? <img src={a.url} alt="" /> : <Icon name="doc" size={16} />}
              <span style={{ maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.name}</span>
              <button onClick={() => setAtts(atts.filter((_, j) => j !== i))} aria-label="Entfernen"><Icon name="close" size={14} /></button>
            </span>
          ))}
          {uploading > 0 && <span className="att glass"><div className="dots" style={{ padding: 0 }}><i /><i /><i /></div></span>}
        </div>
      )}
      <div className="mode-row">
        {MODES.filter((m) => !(me?.user?.kids_mode && m.id === "video")).map((m) => {
          const on = mode === m.id;
          const lock = locked(m);
          return (
            <button key={m.id} className={"chip glass tap" + (on ? " on" : "") + (lock ? " locked" : "")} onClick={() => (lock ? openPaywall() : setMode(m.id))} aria-pressed={on}>
              <Icon name={lock ? "lock" : m.icon} size={13} stroke={1.6} />{m.title}
            </button>
          );
        })}
        <span className="spacer" />
        <TierMenu tier={tier} setTier={setTier} />
      </div>
      <div className="capsule glass">
        <input ref={fileRef} type="file" multiple hidden onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
        <button className="cbtn" onClick={() => fileRef.current?.click()} aria-label="Hochladen" title={api.demo ? "Hochladen" : "Fotos und Dateien"}><Icon name="plus" /></button>
        <textarea
          ref={taRef} rows={1} value={input} placeholder={placeholder} aria-label="Nachricht"
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); if (canSend) onSend(); } }}
          onPaste={(e) => { if (e.clipboardData?.files?.length) { e.preventDefault(); onFiles(e.clipboardData.files); } }}
        />
        {sending ? (
          <button className="cbtn filled" onClick={onStop} aria-label="Antwort stoppen"><Icon name="stop" /></button>
        ) : canSend ? (
          <button className="cbtn filled" onClick={() => onSend()} aria-label="Senden"><Icon name="arrowUp" stroke={2} /></button>
        ) : (
          <>
            <button className={"cbtn" + (dictating ? " active" : "")} onClick={dictate} aria-label={dictating ? "Diktat beenden" : "Diktieren"}><Icon name={dictating ? "wave" : "mic"} /></button>
            {!dictating && <button className="cbtn filled" onClick={onVoice} aria-label="Sprachmodus" title="Sprachmodus"><Icon name="wave" stroke={1.8} /></button>}
          </>
        )}
      </div>
    </div>
  );
}

export function TierMenu({ tier, setTier, up = true }) {
  const { tiers, tier: find, me, openPaywall } = useSM();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = find(tier || null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const day = me?.usage?.units_day;
  const short = (l) => l.replace(/^StrawMind /, "");
  return (
    <div className="menu-wrap" ref={ref}>
      <button className="chip glass tap" onClick={() => setOpen(!open)} aria-haspopup="menu" aria-expanded={open} aria-label={`Modell: ${current.label}`}>
        <Icon name={TIER_ICON[current.id] || "sparkle"} size={13} stroke={1.6} />{current.id === "standard" ? "StrawMind" : short(current.label)}
        <Icon name="chevronUpDown" size={11} stroke={2} style={{ opacity: .6 }} />
      </button>
      {open && (
        <div className={"menu glass" + (up ? "" : " down")} role="menu">
          {tiers.map((t) => (
            <button key={t.id} role="menuitem" className={"menu-item" + (t.allowed === false ? " dim" : "")} onClick={() => { if (t.allowed === false) openPaywall(); else setTier(t.id); setOpen(false); }}>
              <Icon name={t.id === current.id ? "check" : t.allowed === false ? "lock" : TIER_ICON[t.id]} size={19} />
              <span>
                <div className="l">{t.label}</div>
                <div className="d">{t.desc} · {t.cost} E pro Nachricht{t.allowed === false ? ` · ab ${t.needs === "pro" ? "Pro" : "Plus"}` : ""}</div>
              </span>
            </button>
          ))}
          {day?.limit != null && <div className="menu-foot">Heute {Math.round(day.used || 0)} von {Math.round(day.limit)} Einheiten genutzt</div>}
        </div>
      )}
    </div>
  );
}

// ---------------- Karten ----------------

function CardFrame({ icon, title, sub, pink, action, children }) {
  return (
    <div className="card">
      <div className="card-head">
        <span className={"plate" + (pink ? " pink" : "")}><Icon name={icon} size={19} /></span>
        <span style={{ minWidth: 0 }}><div className="t">{title}</div>{sub && <div className="s">{sub}</div>}</span>
        {action && <span className="go">{action}</span>}
      </div>
      {children}
    </div>
  );
}

const fmtSize = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1).replace(".", ",")} MB` : n > 1024 ? `${Math.round(n / 1024)} KB` : n ? `${n} B` : "");

export function ResultCard({ card }) {
  const { api, setTab, setSubId } = useSM();
  if (!card || typeof card !== "object") return null;
  const open = async () => {
    try {
      let url = card.url;
      if (!url && (card.file_id || card.file_uri)) url = (await api.call("files/sign", { file_id: card.file_id, file_uri: card.file_uri }))?.url;
      if (url) window.open(url, "_blank", "noopener");
    } catch { /* nichts */ }
  };
  switch (card.type) {
    case "image":
      return <CardFrame icon="image" title={card.title || "Bild"} sub={card.prompt ? card.prompt.slice(0, 80) : null}>{card.url && <img className="full" src={card.url} alt={card.title || "Bild"} />}</CardFrame>;
    case "video":
      return <CardFrame icon="film" title={card.title || "Video"} pink>{card.url && <video src={card.url} controls playsInline />}</CardFrame>;
    case "audio": case "podcast": case "song":
      return <CardFrame icon={card.type === "podcast" ? "mic" : "speaker"} title={card.title || "Audio"} sub={card.voice ? `Stimme: ${card.voice}` : card.mood ? `Stimmung: ${card.mood}` : null} pink>{(card.url || card.voice_url) && <audio src={card.url || card.voice_url} controls />}</CardFrame>;
    case "file": case "model3d":
      return <CardFrame icon="doc" title={card.name || card.title || "Datei"} sub={fmtSize(card.size)} action={<button className="chip-btn" onClick={open}><Icon name="download" size={16} />Öffnen</button>} />;
    case "widget": {
      const spec = parseSpec(card.spec);
      return (
        <CardFrame icon="widget" title={card.name || spec?.name || "Widget"} sub="Eigenes Widget · im Apps-Tab unter WidgetGen" action={<button className="chip-btn" onClick={() => { setTab("apps"); setSubId("widgetgen"); }}>Ansehen</button>}>
          {spec && <div style={{ display: "flex", justifyContent: "center", padding: "6px 0" }}><WidgetView spec={spec} width={spec.family === "small" ? 170 : 300} /></div>}
        </CardFrame>
      );
    }
    case "timer": return <TimerCard card={card} />;
    case "chart": return <ChartCard card={card} />;
    case "sources":
      return (
        <CardFrame icon="globe" title="Quellen">
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {(card.sources || []).slice(0, 8).map((s, i) => <a key={i} href={s.url} target="_blank" rel="noopener noreferrer" className="md-link" style={{ fontSize: ".92em" }}>{s.title || s.url}</a>)}
          </div>
        </CardFrame>
      );
    case "app":
      return <CardFrame icon="app" title={card.title || "Web-App"} sub="Von StrawMind gebaut" action={card.public_url && <a className="chip-btn dark" href={card.public_url} target="_blank" rel="noopener noreferrer">Öffnen</a>} />;
    case "agent":
      return <CardFrame icon="agent" title={card.title || "Agent gestartet"} sub="Arbeitet im Hintergrund weiter" pink action={<button className="chip-btn" onClick={() => { setTab("agent"); setSubId(card.task_id); }}>Ansehen</button>} />;
    case "qr":
      return <CardFrame icon="qr" title={card.title || "QR-Code"} sub={card.url}>{card.image_url && <img className="full" src={card.image_url} alt="QR-Code" style={{ maxWidth: 220 }} />}</CardFrame>;
    case "memory": return <CardFrame icon="brain" title="Gemerkt" sub={card.text} />;
    case "note": return <CardFrame icon="note" title="Notiz angelegt" sub={card.title} />;
    case "event": return <CardFrame icon="calendar" title="Termin eingetragen" sub={`${card.title || ""} · ${card.date || ""} ${card.time || ""}`} />;
    case "weather": return <CardFrame icon="sun" title={`Wetter · ${card.city || "Hamburg"}`} sub={card.temperature != null ? `${card.temperature} °C` : null} />;
    case "map": return <CardFrame icon="globe" title={card.title || card.query || "Karte"} action={card.lat != null && <a className="chip-btn" href={`https://maps.apple.com/?ll=${card.lat},${card.lng}&q=${encodeURIComponent(card.title || "")}`} target="_blank" rel="noopener noreferrer">Karte</a>} />;
    case "plant": return <CardFrame icon="sparkle" title={card.identified || card.title || "Pflanze"} sub={card.scientific} />;
    case "survey": return <CardFrame icon="survey" title={card.title || "Umfrage"} sub={`${(card.questions || []).length} Fragen`} />;
    default: return <CardFrame icon="sparkle" title={card.title || card.name || "Ergebnis"} sub={card.text || null} />;
  }
}

function TimerCard({ card }) {
  const total = Number(card.seconds || 0);
  const [left, setLeft] = useState(total);
  const [run, setRun] = useState(true);
  useEffect(() => {
    if (!run || left <= 0) return;
    const t = setInterval(() => setLeft((x) => Math.max(0, x - 1)), 1000);
    return () => clearInterval(t);
  }, [run, left]);
  const mm = String(Math.floor(left / 60)).padStart(2, "0");
  const ss = String(left % 60).padStart(2, "0");
  return (
    <CardFrame icon="clock" title={card.label || "Timer"} sub={left === 0 ? "Fertig" : "läuft"} action={<button className="chip-btn" onClick={() => setRun(!run)}><Icon name={run ? "pause" : "play"} size={15} />{run ? "Pause" : "Weiter"}</button>}>
      <div className="timer-big">{mm}:{ss}</div>
      <div className="progress"><i style={{ width: `${total ? (100 * (total - left)) / total : 0}%` }} /></div>
    </CardFrame>
  );
}

function ChartCard({ card }) {
  const series = card.series || [];
  const labels = card.labels || [];
  const all = series.flatMap((s) => s.values || []).map(Number).filter((n) => !Number.isNaN(n));
  if (!all.length) return <CardFrame icon="gauge" title={card.title || "Diagramm"} />;
  const W = 320, H = 150, P = 8;
  const min = Math.min(...all), max = Math.max(...all);
  const span = max - min || 1;
  const n = Math.max(...series.map((s) => (s.values || []).length));
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, n - 1);
  const y = (v) => H - P - ((v - min) * (H - 2 * P)) / span;
  const colors = ["#FF009E", "#000", "#FF69C5", "rgba(0,0,0,.45)"];
  const bar = card.chart === "bar";
  const fmt = (v) => Number(v).toLocaleString("de-DE", { maximumFractionDigits: 2 });
  return (
    <CardFrame icon="gauge" title={card.title || "Diagramm"} sub={`${fmt(min)} – ${fmt(max)}${card.unit ? " " + card.unit : ""}`}>
      <div className="chart">
        <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={card.title || "Diagramm"}>
          <defs><linearGradient id="smchart" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FF009E" stopOpacity=".22" /><stop offset="1" stopColor="#FF009E" stopOpacity="0" /></linearGradient></defs>
          {[0, .5, 1].map((f) => <line key={f} x1={P} x2={W - P} y1={P + f * (H - 2 * P)} y2={P + f * (H - 2 * P)} stroke="rgba(0,0,0,.07)" />)}
          {series.map((s, si) => {
            const vals = (s.values || []).map(Number);
            if (bar) {
              const bw = (W - 2 * P) / vals.length * .6;
              return vals.map((v, i) => <rect key={`${si}-${i}`} x={P + (i + .2) * (W - 2 * P) / vals.length} y={y(v)} width={bw} height={H - P - y(v)} rx="3" fill={colors[si % 4]} opacity=".85" />);
            }
            const pts = vals.map((v, i) => `${x(i)},${y(v)}`).join(" ");
            return (
              <g key={si}>
                {si === 0 && <polygon points={`${x(0)},${H - P} ${pts} ${x(vals.length - 1)},${H - P}`} fill="url(#smchart)" />}
                <polyline points={pts} fill="none" stroke={colors[si % 4]} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
              </g>
            );
          })}
          {labels.length > 0 && [0, Math.floor((labels.length - 1) / 2), labels.length - 1].map((i) => <text key={i} x={x(i)} y={H + 14} fontSize="10" textAnchor="middle" fill="rgba(0,0,0,.45)">{labels[i]}</text>)}
        </svg>
      </div>
    </CardFrame>
  );
}
