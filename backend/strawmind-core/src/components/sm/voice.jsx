import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "./icons";
import { speakable } from "./markdown";
import { useSM } from "./StrawMindWeb";
import { TierMenu } from "./chat";

// Vollbild-Sprachmodus im Browser: zuhören (Spracherkennung des Browsers), Sprechpause erkennen,
// Frage in den Chat schicken (Antwortstil „gesprochen“), Antwort Satz für Satz vorlesen, während sie entsteht.
// Unterbrechen: auf den Kreis tippen. Alles landet im offenen Chat.

const LABEL = {
  idle: "Tippe auf den Kreis, um zu sprechen",
  listening: "Ich höre zu …",
  thinking: "Denkt nach …",
  speaking: "Spricht – tippe, um zu unterbrechen",
  muted: "Mikrofon aus",
};

function bestVoice() {
  const voices = window.speechSynthesis?.getVoices?.() || [];
  const de = voices.filter((v) => /^de(-|_|$)/i.test(v.lang));
  const score = (v) => (/premium/i.test(v.name) ? 5 : 0) + (/enhanced|erweitert/i.test(v.name) ? 4 : 0) + (/siri/i.test(v.name) ? 3 : 0) + (/google/i.test(v.name) ? 2 : 0) + (/natural|online/i.test(v.name) ? 3 : 0) + (v.localService ? 0 : 1) + (/de-DE/i.test(v.lang) ? 1 : 0);
  return de.sort((a, b) => score(b) - score(a))[0] || null;
}

export function VoiceMode({ session, tier, setTier, onClose, demoState = null }) {
  const { me } = useSM();
  const [state, setStateRaw] = useState(demoState || "idle");
  const [partial, setPartial] = useState("");
  const [sentence, setSentence] = useState(demoState === "speaking" ? "Weil die Luft das blaue Licht der Sonne viel stärker streut als das rote." : "");
  const [lines, setLines] = useState(demoState ? [{ u: true, t: "Warum ist der Himmel eigentlich blau?" }] : []);
  const [muted, setMuted] = useState(false);
  const [showText, setShowText] = useState(false);
  const [failed, setFailed] = useState(null);
  const stateRef = useRef(state);
  const setState = (s) => { stateRef.current = s; setStateRaw(s); };
  const level = useRef(demoState === "speaking" ? 0.6 : 0);
  const rec = useRef(null);
  const partialRef = useRef("");
  const lastChange = useRef(Date.now());
  const queue = useRef([]);
  const media = useRef(null);
  const gen = useRef(0);
  const mutedRef = useRef(false);
  const alive = useRef(true);
  const askingRef = useRef(false);
  const day = me?.usage?.units_day;

  // ---------- Vorlesen ----------
  const speakNext = useCallback(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    if (!queue.current.length) {
      setSentence("");
      if (!askingRef.current && alive.current && stateRef.current === "speaking") listen();
      return;
    }
    const text = queue.current.shift();
    setSentence(text);
    setState("speaking");
    const u = new SpeechSynthesisUtterance(text);
    const v = bestVoice();
    if (v) u.voice = v;
    u.lang = "de-DE";
    u.rate = 1.04;
    u.onboundary = () => { level.current = 0.75; };
    u.onend = () => { level.current = 0.2; if (stateRef.current === "speaking") speakNext(); };
    u.onerror = () => { if (stateRef.current === "speaking") speakNext(); };
    synth.speak(u);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const say = useCallback((raw) => {
    const t = speakable(raw);
    if (!t) return;
    queue.current.push(t);
    if (!window.speechSynthesis?.speaking && stateRef.current !== "speaking") speakNext();
  }, [speakNext]);

  const cut = useCallback((text, consumed, final) => {
    const rest = text.slice(consumed);
    let pos = 0, last = 0, s = "";
    for (const ch of rest) {
      s += ch; pos += ch.length;
      if (".!?:\n".includes(ch) && s.trim().length > 2) { say(s); s = ""; last = pos; }
    }
    if (final && s.trim()) { say(s); last = pos; }
    return consumed + last;
  }, [say]);

  // ---------- Fragen ----------
  const ask = useCallback(async (text) => {
    askingRef.current = true;
    setState("thinking");
    if (session.sendingRef.current) {
      session.stop();
      for (let i = 0; i < 40 && session.sendingRef.current; i++) await new Promise((r) => setTimeout(r, 75));
    }
    let consumed = 0;
    const done = session.send({ text, mode: "auto", tier, style: "voice" });
    const poll = setInterval(() => { consumed = cut(session.streamRef.current || "", consumed, false); }, 80);
    const result = await done;
    clearInterval(poll);
    askingRef.current = false;
    if (!alive.current) return;
    const final = result?.message?.text ?? session.streamRef.current ?? "";
    if (final) {
      cut(final, final.startsWith((session.streamRef.current || "").slice(0, consumed)) ? consumed : 0, true);
      setLines((l) => [...l, { u: false, t: speakable(final), e: result?.message?.units }]);
    } else if (result?.error) {
      setLines((l) => [...l, { u: false, t: result.error }]);
      say(result.error);
    }
    if (!queue.current.length && !window.speechSynthesis?.speaking) listen();
  }, [session, tier, cut, say]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Zuhören ----------
  const stopRec = () => { const r = rec.current; rec.current = null; if (r) { r.onend = null; r.onresult = null; r.onerror = null; try { r.abort(); } catch { /* weg */ } } };

  const finish = useCallback(() => {
    const text = partialRef.current.trim();
    stopRec();
    partialRef.current = "";
    setPartial("");
    if (!text) { listen(); return; }
    setLines((l) => [...l, { u: true, t: text }]);
    ask(text);
  }, [ask]); // eslint-disable-line react-hooks/exhaustive-deps

  function listen() {
    if (!alive.current) return;
    if (mutedRef.current) { setState("muted"); return; }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { setFailed("Dein Browser hat keine Spracherkennung. Nutze Safari, Chrome oder Edge."); return; }
    stopRec();
    const my = ++gen.current;
    const r = new SR();
    r.lang = "de-DE";
    r.interimResults = true;
    r.continuous = true;
    partialRef.current = "";
    setPartial("");
    lastChange.current = Date.now();
    r.onresult = (e) => {
      if (my !== gen.current) return;
      let t = "";
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      if (t !== partialRef.current) { partialRef.current = t; setPartial(t); lastChange.current = Date.now(); }
    };
    r.onerror = (e) => {
      if (my !== gen.current) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setFailed("Bitte erlaube den Zugriff aufs Mikrofon.");
    };
    r.onend = () => {
      if (my !== gen.current || stateRef.current !== "listening") return;
      if (partialRef.current.trim()) finish();
      else setTimeout(() => { if (my === gen.current && stateRef.current === "listening") listen(); }, 300);
    };
    rec.current = r;
    setState("listening");
    try { r.start(); } catch { /* läuft schon */ }
  }

  // Start: Mikrofonpegel (für den Kreis) und Zuhören.
  useEffect(() => {
    alive.current = true;
    if (demoState) return () => { alive.current = false; };
    // iOS Safari: Sprachausgabe einmal im Klick-Kontext freischalten.
    try { const u = new SpeechSynthesisUtterance(" "); u.volume = 0; window.speechSynthesis?.speak(u); } catch { /* egal */ }
    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        media.current = { stream, ctx, an, buf: new Uint8Array(an.fftSize) };
      } catch {
        setFailed("Bitte erlaube den Zugriff aufs Mikrofon.");
        return;
      }
      listen();
    })();
    const watch = setInterval(() => {
      if (stateRef.current === "listening" && partialRef.current.trim() && Date.now() - lastChange.current > 1300) finish();
    }, 150);
    return () => {
      alive.current = false;
      clearInterval(watch);
      stopRec();
      window.speechSynthesis?.cancel();
      const m = media.current;
      if (m) { m.stream.getTracks().forEach((t) => t.stop()); m.ctx.close().catch(() => {}); }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const interrupt = () => {
    window.speechSynthesis?.cancel();
    queue.current = [];
    setSentence("");
    listen();
  };
  const tapOrb = () => {
    const s = stateRef.current;
    if (s === "speaking" || s === "thinking") interrupt();
    else if (s === "listening" && partialRef.current.trim()) finish();
    else if (s === "muted") toggleMute();
    else listen();
  };
  const toggleMute = () => {
    const m = !mutedRef.current;
    mutedRef.current = m;
    setMuted(m);
    if (m) { stopRec(); if (stateRef.current === "listening") setState("muted"); }
    else if (["muted", "idle"].includes(stateRef.current)) listen();
  };
  const close = () => { alive.current = false; stopRec(); window.speechSynthesis?.cancel(); onClose(); };
  useEffect(() => { const k = (e) => { if (e.key === "Escape") close(); if (e.key === " " && e.target === document.body) { e.preventDefault(); tapOrb(); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); });

  const caption = state === "listening" ? partial : state === "speaking" ? sentence : state === "thinking" ? (lines.filter((l) => l.u).at(-1)?.t || "") : "";

  return (
    <div className="voice" role="dialog" aria-label="Sprachmodus">
      <div className="sm-glow" />
      <div className="voice-top">
        <TierMenu tier={tier} setTier={setTier} up={false} />
        {day?.limit != null && <span className="chip glass">{Math.max(0, Math.round(day.limit - (day.used || 0)))} E übrig</span>}
      </div>
      <div className="voice-stage">
        {showText ? (
          <div className="vlines">
            {!lines.length && <div style={{ color: "var(--ink2)" }}>Noch nichts gesagt.</div>}
            {lines.map((l, i) => <div key={i} className={"vline" + (l.u ? " u" : "")}>{l.t}{l.e ? <div className="e">{l.e} E</div> : null}</div>)}
            {partial && <div className="vline u" style={{ color: "var(--ink2)" }}>{partial}</div>}
          </div>
        ) : (
          <>
            <Orb state={failed ? "muted" : state} level={level} media={media} onTap={tapOrb} />
            <div className={"caption" + (state === "thinking" ? " dim" : "")}>{caption || " "}</div>
          </>
        )}
      </div>
      <div className="voice-state" aria-live="polite">{failed || LABEL[state]}</div>
      <div className="voice-ctrls">
        <button className={"vbtn glass tap" + (muted ? " on" : "")} onClick={toggleMute} aria-label={muted ? "Mikrofon an" : "Mikrofon aus"}><Icon name={muted ? "micOff" : "mic"} size={24} /></button>
        <button className="vbtn end" onClick={close} aria-label="Sprachmodus beenden"><Icon name="close" size={26} stroke={1.8} /></button>
        <button className={"vbtn glass tap" + (showText ? " on" : "")} onClick={() => setShowText(!showText)} aria-label={showText ? "Kreis zeigen" : "Text zeigen"}><Icon name={showText ? "circleDot" : "text"} size={24} /></button>
      </div>
    </div>
  );
}

/** Leuchtender Kreis aus weichen Farbwolken (Hellrosa, Lila, Rosa, Pink – kein Gelb oder Elfenbein neben Pink), atmet mit dem Pegel. */
function Orb({ state, level, media, onTap }) {
  const cv = useRef(null);
  const wrap = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  useEffect(() => {
    const c = cv.current;
    const ctx = c.getContext("2d");
    let raf;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const draw = (ms) => {
      const t = ms / 1000;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const d = Math.round((wrap.current?.clientWidth || 260) * dpr);
      if (c.width !== d) { c.width = d; c.height = d; }
      const r = d / 2;
      const s = stateRef.current;
      const muted = s === "muted";
      ctx.clearRect(0, 0, d, d);
      let g = ctx.createRadialGradient(r, r, 0, r, r, r);
      g.addColorStop(0, "#FFFDD5"); g.addColorStop(1, muted ? "#EDEDED" : "#FFC3E7");
      ctx.fillStyle = g; ctx.fillRect(0, 0, d, d);
      const speed = s === "thinking" ? 1.6 : s === "speaking" ? 0.9 : 0.5;
      const cols = muted ? ["rgba(150,150,150,.35)", "rgba(200,200,200,.4)", "rgba(255,255,255,.7)", "rgba(170,170,170,.3)"] : ["rgba(255,195,231,.95)", "rgba(255,178,238,.9)", "rgba(255,105,197,.75)", "rgba(255,0,158,.55)"];
      cols.forEach((col, i) => {
        const a = (reduce ? 0 : t) * speed + i * 1.57;
        const orbit = r * (0.3 + 0.06 * Math.sin(t * 0.7 + i));
        const x = r + Math.cos(a) * orbit, y = r + Math.sin(a * 1.21) * orbit;
        const br = r * (0.72 + 0.1 * Math.sin(t * 1.3 + i * 2));
        const gg = ctx.createRadialGradient(x, y, 0, x, y, br);
        gg.addColorStop(0, col); gg.addColorStop(1, col.replace(/[\d.]+\)$/, "0)"));
        ctx.fillStyle = gg; ctx.fillRect(0, 0, d, d);
      });
      const hl = ctx.createRadialGradient(r * 0.62, r * 0.42, 0, r * 0.62, r * 0.42, r * 0.55);
      hl.addColorStop(0, "rgba(255,255,255,.6)"); hl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = hl; ctx.fillRect(0, 0, d, d);
      // Pegel: Mikrofon beim Zuhören, sanftes Atmen plus Wort-Impulse beim Sprechen (immer zwischen 0 und 1).
      let target = 0;
      const mm = media?.current;
      if (s === "listening" && mm) {
        mm.an.getByteTimeDomainData(mm.buf);
        let sum = 0;
        for (const b of mm.buf) { const v = (b - 128) / 128; sum += v * v; }
        const db = 20 * Math.log10(Math.max(Math.sqrt(sum / mm.buf.length), 1e-5));
        target = Math.min(1, Math.max(0, (db + 55) / 40));
      } else if (s === "speaking") {
        target = 0.35 + 0.15 * Math.sin(t * 6);
      }
      level.current = Math.min(1, Math.max(0, level.current * 0.85 + target * 0.15));
      const k = s === "listening" || s === "speaking" ? 1 + level.current * 0.1 : 1;
      if (wrap.current) wrap.current.style.transform = `scale(${k.toFixed(3)})`;
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [level, media]);
  return <div className="orb" ref={wrap} onClick={onTap} role="button" tabIndex={0} aria-label="Sprachkreis"><canvas ref={cv} /></div>;
}
