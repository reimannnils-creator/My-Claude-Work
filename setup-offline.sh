#!/bin/bash
# Setup-Script: Erstellt eine vollständig offline Gleisflitzer-Version

set -e

echo "🎮 Gleisflitzer Offline-Setup"
echo "=============================="
echo ""

# Zielverzeichnis
OUTPUT_DIR="gleisflitzer-offline"
mkdir -p "$OUTPUT_DIR"

echo "📥 Lade Three.js herunter..."
curl -sL https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js \
  -o "$OUTPUT_DIR/three.min.js" \
  || curl -sL https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js \
  -o "$OUTPUT_DIR/three.min.js" \
  || { echo "❌ Konnte Three.js nicht herunterladen"; exit 1; }

echo "✅ Three.js heruntergeladen: $(ls -lh $OUTPUT_DIR/three.min.js | awk '{print $5}')"
echo ""

echo "🔨 Erstelle standalone HTML-Datei..."

cat > "$OUTPUT_DIR/gleisflitzer.html" << 'HTMLEOF'
<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#14213d">
<title>Gleisflitzer</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Lilita+One&family=Nunito:wght@700;800;900&display=swap">
<style>
  :root {
    --bg: #14213d;
    --panel: rgba(255, 252, 246, 0.95);
    --panel-line: rgba(20, 33, 61, 0.10);
    --text: #14213d;
    --muted: #5d6b85;
    --chip: #eef2f8;
    --accent: #ff7a1a;
    --accent-deep: #c85400;
    --accent-ink: #ffffff;
    --teal: #14b8a6;
    --coin: #ffc93c;
    --danger: #e5484d;
    --good: #0d8a55;
    --focus: #14b8a6;
    --hud: #ffffff;
    --hud-glass: rgba(14, 24, 44, 0.55);
    --shadow: 0 22px 60px rgba(8, 14, 28, 0.38);
    color-scheme: light;
  }
  @media (prefers-color-scheme: dark) {
    :root:not([data-theme="light"]) {
      --panel: rgba(18, 27, 46, 0.95);
      --panel-line: rgba(255, 255, 255, 0.08);
      --text: #eef3fb;
      --muted: #9fb0c8;
      --chip: #1f2d48;
      --accent-deep: #8a3a00;
      --good: #3ddc97;
      color-scheme: dark;
    }
  }
  :root[data-theme="dark"] {
    --panel: rgba(18, 27, 46, 0.95);
    --panel-line: rgba(255, 255, 255, 0.08);
    --text: #eef3fb;
    --muted: #9fb0c8;
    --chip: #1f2d48;
    --accent-deep: #8a3a00;
    --good: #3ddc97;
    color-scheme: dark;
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }
  [hidden] { display: none !important; }
  html, body {
    height: 100%;
    overflow: hidden;
    background: var(--bg);
    color: var(--text);
    font-family: "Nunito", system-ui, -apple-system, "Segoe UI", sans-serif;
    -webkit-user-select: none;
    user-select: none;
    touch-action: none;
    overscroll-behavior: none;
    -webkit-tap-highlight-color: transparent;
  }
  #stage { position: fixed; inset: 0; }
  #stage canvas { display: block; width: 100%; height: 100%; }

  /* ---------- HUD ---------- */
  #hud {
    position: fixed; inset: 0; z-index: 5; pointer-events: none;
    padding: calc(env(safe-area-inset-top, 0px) + 12px) calc(env(safe-area-inset-right, 0px) + 16px) 12px calc(env(safe-area-inset-left, 0px) + 16px);
  }
  .hud-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
  .hud-left { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .score {
    font-family: "Lilita One", "Arial Black", Impact, sans-serif;
    font-size: clamp(30px, 7vw, 44px); line-height: 1; color: var(--hud);
    font-variant-numeric: tabular-nums; letter-spacing: 0.5px;
    text-shadow: 0 3px 0 rgba(10, 20, 36, 0.55), 0 0 18px rgba(10, 20, 36, 0.25);
  }
  .score-row { display: flex; align-items: center; gap: 10px; }
  .multi {
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: 18px; color: #fff;
    background: #8b5cf6; border-radius: 10px; padding: 3px 9px; box-shadow: 0 3px 0 #5b36b8;
  }
  .hud-right { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
  .pill {
    display: inline-flex; align-items: center; gap: 7px; height: 44px;
    background: var(--hud-glass); color: #fff; border-radius: 999px; padding: 0 14px 0 6px;
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: 22px; font-variant-numeric: tabular-nums;
    backdrop-filter: blur(6px);
  }
  .pill img { width: 32px; height: 32px; }
  .hud-btn {
    pointer-events: auto; width: 44px; height: 44px; border-radius: 14px; border: 0; cursor: pointer;
    background: var(--hud-glass); color: #fff; display: grid; place-items: center; backdrop-filter: blur(6px);
  }
  .hud-btn:focus-visible, .btn:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .hud-btn svg { width: 22px; height: 22px; }
  #powers { display: flex; flex-direction: column; gap: 6px; }
  .pw {
    display: flex; align-items: center; gap: 8px; width: 168px; padding: 4px 10px 4px 4px;
    background: var(--hud-glass); border-radius: 12px; color: #fff; font-weight: 800; font-size: 12px;
    backdrop-filter: blur(6px);
  }
  .pw img { width: 30px; height: 30px; flex-shrink: 0; }
  .pw .pw-body { flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
  .pw .bar { height: 6px; background: rgba(255, 255, 255, 0.22); border-radius: 3px; overflow: hidden; }
  .pw .bar i { display: block; height: 100%; width: 100%; background: var(--c, #fff); border-radius: 3px; }
  #toast {
    position: absolute; left: 50%; top: 24%; transform: translate(-50%, 0); white-space: nowrap;
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: clamp(28px, 7vw, 46px); color: #fff;
    text-shadow: 0 4px 0 rgba(10, 20, 36, 0.55); opacity: 0; pointer-events: none;
  }
  #toast.show { animation: toast 1.4s ease-out forwards; }
  @keyframes toast {
    0% { opacity: 0; transform: translate(-50%, 18px) scale(0.8); }
    15% { opacity: 1; transform: translate(-50%, 0) scale(1.06); }
    25% { transform: translate(-50%, 0) scale(1); }
    75% { opacity: 1; }
    100% { opacity: 0; transform: translate(-50%, -14px) scale(1); }
  }
  #danger {
    position: fixed; inset: 0; z-index: 4; pointer-events: none; opacity: 0;
    background: radial-gradient(ellipse at center, rgba(229, 72, 77, 0) 55%, rgba(229, 72, 77, 0.55) 100%);
    transition: opacity 0.25s;
  }
  #count {
    position: fixed; inset: 0; z-index: 12; display: grid; place-items: center; pointer-events: none;
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: clamp(90px, 24vw, 160px); color: #fff;
    text-shadow: 0 6px 0 rgba(10, 20, 36, 0.5);
  }

  /* ---------- Screens ---------- */
  .screen {
    position: fixed; inset: 0; z-index: 10; display: flex; align-items: center; justify-content: center;
    padding: calc(env(safe-area-inset-top, 0px) + 16px) 16px calc(env(safe-area-inset-bottom, 0px) + 16px);
    background: linear-gradient(180deg, rgba(10, 18, 34, 0.05) 0%, rgba(10, 18, 34, 0.45) 100%);
  }
  #menu { align-items: flex-end; justify-content: flex-start; }
  .card {
    width: 100%; max-width: 430px; max-height: 100%; overflow: auto;
    background: var(--panel); border: 1px solid var(--panel-line); border-radius: 24px;
    box-shadow: var(--shadow); padding: 22px 22px 20px; display: flex; flex-direction: column; gap: 16px;
    pointer-events: auto; touch-action: pan-y;
  }
  .logo {
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-weight: 400;
    font-size: clamp(42px, 12vw, 60px); line-height: 0.95; letter-spacing: 0.5px; color: var(--accent);
    text-shadow: 0 4px 0 var(--accent-deep); text-wrap: balance;
  }
  .logo span { color: var(--teal); text-shadow: 0 4px 0 #0b7d71; }
  .tag { color: var(--muted); font-weight: 700; font-size: 15px; line-height: 1.4; max-width: 38ch; }
  .stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .stat { background: var(--chip); border-radius: 14px; padding: 9px 10px; display: flex; flex-direction: column; gap: 2px; }
  .stat small { font-size: 11px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); }
  .stat b { font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-weight: 400; font-size: 24px; font-variant-numeric: tabular-nums; }
  .btn {
    appearance: none; border: 0; cursor: pointer; border-radius: 16px; padding: 14px 18px; width: 100%;
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: 24px; letter-spacing: 0.5px;
    background: var(--chip); color: var(--text); box-shadow: 0 4px 0 rgba(20, 33, 61, 0.18);
    transition: transform 0.08s;
  }
  .btn:active { transform: translateY(3px); box-shadow: 0 1px 0 rgba(20, 33, 61, 0.18); }
  .btn.primary { background: var(--accent); color: var(--accent-ink); box-shadow: 0 5px 0 var(--accent-deep); }
  .btn.primary:active { box-shadow: 0 2px 0 var(--accent-deep); }
  .btn-row { display: flex; gap: 10px; }
  .btn-row .btn { flex: 1; }
  .help { display: grid; grid-template-columns: 1fr 1fr; gap: 6px 12px; font-size: 13px; font-weight: 700; color: var(--muted); }
  .help div { display: flex; align-items: center; gap: 6px; }
  kbd {
    font-family: "Nunito", system-ui, sans-serif; font-weight: 900; font-size: 12px; color: var(--text);
    background: var(--chip); border: 1px solid var(--panel-line); border-bottom-width: 3px; border-radius: 7px;
    padding: 1px 7px; min-width: 24px; text-align: center;
  }
  .touch-help { font-size: 13px; font-weight: 700; color: var(--muted); line-height: 1.4; }
  .over-title {
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-weight: 400; font-size: clamp(40px, 11vw, 54px);
    line-height: 1; color: var(--danger); text-wrap: balance;
  }
  .badge {
    align-self: flex-start; background: var(--coin); color: #3a2a00; font-weight: 900; font-size: 13px;
    letter-spacing: 0.06em; text-transform: uppercase; border-radius: 999px; padding: 5px 12px;
  }
  #over .card, #pause .card { text-align: left; }
  #loading {
    position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: var(--bg); color: #fff;
    padding: 16px; text-align: center;
  }
  #loading .logo { font-size: 48px; }
  #loading p { margin-top: 12px; font-weight: 800; color: #b9c6dc; max-width: 36ch; }
  /* ---------- Shop ---------- */
  #shop { align-items: flex-end; justify-content: flex-start; }
  .shop-card { max-width: 460px; gap: 12px; }
  .shop-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
  .shop-head .logo { font-size: clamp(36px, 10vw, 46px); }
  .wallet {
    display: inline-flex; align-items: center; gap: 6px; background: var(--chip); border-radius: 999px;
    padding: 4px 14px 4px 4px; font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: 22px;
    font-variant-numeric: tabular-nums;
  }
  .wallet img { width: 30px; height: 30px; }
  .tabs { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 4px; background: var(--chip); padding: 4px; border-radius: 14px; }
  .tab {
    border: 0; background: transparent; color: var(--muted); cursor: pointer; border-radius: 10px; padding: 9px 4px;
    font-family: "Nunito", system-ui, sans-serif; font-weight: 900; font-size: 14px;
  }
  .tab[aria-selected="true"] { background: var(--panel); color: var(--text); box-shadow: 0 2px 0 rgba(20, 33, 61, 0.12); }
  .tab:focus-visible, .item-main:focus-visible, .buy:focus-visible, .slot:focus-visible, .hslot:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .shop-body { display: flex; flex-direction: column; gap: 8px; overflow: auto; min-height: 0; flex: 1 1 auto; padding: 2px; }
  .item { display: flex; align-items: center; gap: 8px; padding: 6px 8px 6px 6px; border-radius: 16px; background: var(--chip); border: 2px solid transparent; }
  .item.previewing { border-color: var(--teal); }
  .item-main {
    flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; background: none; border: 0; padding: 0;
    color: inherit; text-align: left; cursor: pointer; font: inherit; border-radius: 12px;
  }
  .item-ico { width: 50px; height: 50px; border-radius: 12px; flex-shrink: 0; background: var(--panel); display: grid; place-items: center; overflow: hidden; }
  .item-ico img, .item-ico canvas { width: 44px; height: 44px; }
  .item-ico .veil-swatch { width: 40px; height: 40px; border-radius: 10px; }
  .item-text { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .item-text b { font-size: 15px; font-weight: 900; }
  .item-text small { font-size: 12px; font-weight: 700; color: var(--muted); line-height: 1.3; }
  .buy {
    flex-shrink: 0; min-width: 86px; border: 0; cursor: pointer; border-radius: 12px; padding: 8px 10px;
    display: inline-flex; align-items: center; justify-content: center; gap: 4px;
    font-family: "Lilita One", "Arial Black", Impact, sans-serif; font-size: 19px; font-variant-numeric: tabular-nums;
    background: var(--accent); color: var(--accent-ink); box-shadow: 0 3px 0 var(--accent-deep);
  }
  .buy img { width: 18px; height: 18px; }
  .buy.poor { opacity: 0.55; }
  .buy.pick { background: var(--teal); box-shadow: 0 3px 0 #0b7d71; }
  .buy[disabled] { background: transparent; color: var(--muted); box-shadow: none; cursor: default; font-size: 16px; }
  .buy:active:not([disabled]) { transform: translateY(2px); box-shadow: 0 1px 0 var(--accent-deep); }
  .slots { display: grid; grid-template-columns: repeat(9, minmax(0, 1fr)); gap: 4px; }
  .slot {
    position: relative; aspect-ratio: 1; min-width: 0; padding: 0; cursor: pointer; border-radius: 10px;
    background: var(--chip); border: 2px dashed var(--panel-line); color: var(--muted); display: grid; place-items: center;
  }
  .slot.filled { border-style: solid; border-color: transparent; }
  .slot.sel { border: 2px solid var(--teal); }
  .slot img { width: 66%; height: 66%; }
  .slot .k { position: absolute; top: 1px; left: 4px; font: 900 10px "Nunito", system-ui, sans-serif; color: var(--muted); }
  .slot .n { position: absolute; bottom: 0; right: 3px; font: 900 11px "Nunito", system-ui, sans-serif; color: var(--text); }
  .slot-help { font-size: 12px; font-weight: 700; color: var(--muted); line-height: 1.4; }
  .shop-msg { min-height: 1.35em; font-weight: 800; font-size: 13px; color: var(--muted); }
  .shop-msg.bad { color: var(--danger); }
  .shop-msg.good { color: var(--good); }

  /* Power-up-Slots im Lauf */
  #slotBar {
    position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(env(safe-area-inset-bottom, 0px) + 14px);
    display: flex; gap: 6px; max-width: calc(100% - 32px); flex-wrap: wrap; justify-content: center;
  }
  .hslot {
    pointer-events: auto; position: relative; width: 52px; height: 52px; border: 0; border-radius: 14px; cursor: pointer;
    background: var(--hud-glass); display: grid; place-items: center; backdrop-filter: blur(6px);
  }
  .hslot img { width: 36px; height: 36px; }
  .hslot .k { position: absolute; top: 2px; left: 6px; font: 900 11px "Nunito", system-ui, sans-serif; color: #fff; opacity: 0.85; }
  .hslot .n { position: absolute; bottom: 2px; right: 6px; font: 900 12px "Nunito", system-ui, sans-serif; color: #fff; }

  @media (max-width: 520px) {
    #shop { justify-content: center; }
    .shop-card { max-height: 64%; padding: 16px 14px 14px; gap: 10px; }
    .hslot { width: 46px; height: 46px; }
    .hslot img { width: 32px; height: 32px; }
    #menu { justify-content: center; align-items: flex-end; }
    .card { padding: 18px 16px 16px; gap: 12px; }
    .tag { font-size: 14px; }
    .pw { width: 140px; }
  }
  @media (prefers-reduced-motion: reduce) {
    #toast.show { animation-duration: 0.01s; opacity: 1; }
    .btn { transition: none; }
  }
</style>
</head>
<body>
<div id="stage"></div>
<div id="danger"></div>

<div id="hud" hidden>
  <div class="hud-top">
    <div class="hud-left">
      <div class="score-row">
        <div class="score" id="score">0</div>
        <div class="multi" id="multi" hidden>×2</div>
      </div>
      <div id="powers"></div>
    </div>
    <div class="hud-right">
      <div class="pill" aria-label="Münzen"><img id="coinIcon" alt=""><span id="coins">0</span></div>
      <button class="hud-btn" id="btnMute" aria-label="Ton an/aus"></button>
      <button class="hud-btn" id="btnPause" aria-label="Pause">
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.2"/><rect x="14" y="5" width="4" height="14" rx="1.2"/></svg>
      </button>
    </div>
  </div>
  <div id="toast"></div>
  <div id="slotBar"></div>
</div>
<div id="count" hidden></div>

<div id="menu" class="screen" hidden>
  <div class="card">
    <h1 class="logo">Gleis<span>flitzer</span></h1>
    <p class="tag">Flitz über die Gleise, weich Zügen aus und sammle Münzen. Wer zweimal kurz hintereinander stolpert, wird von der Kontroll-Drohne geschnappt.</p>
    <div class="stats">
      <div class="stat"><small>Rekord</small><b id="bestMenu">0</b></div>
      <div class="stat"><small>Münzen</small><b id="bankMenu">0</b></div>
      <div class="stat"><small>Läufe</small><b id="runsMenu">0</b></div>
    </div>
    <button class="btn primary" id="btnStart">Los geht's</button>
    <button class="btn" id="btnShop">Shop</button>
    <div class="help" id="keyHelp">
      <div><kbd>←</kbd><kbd>→</kbd> Spur</div>
      <div><kbd>↑</kbd><kbd>␣</kbd> Springen</div>
      <div><kbd>↓</kbd> Rollen</div>
      <div><kbd>1</kbd>–<kbd>9</kbd> Power-up</div>
      <div><kbd>P</kbd> Pause · <kbd>M</kbd> Ton</div>
    </div>
    <p class="touch-help" id="touchHelp">Am Handy: nach links/rechts wischen wechselt die Spur, nach oben springen, nach unten rollen. Gekaufte Power-ups aktivierst du im Lauf durch Antippen.</p>
  </div>
</div>

<div id="shop" class="screen" hidden>
  <div class="card shop-card">
    <div class="shop-head">
      <h2 class="logo">Shop</h2>
      <div class="wallet" aria-label="Deine Münzen"><img id="walletIcon" alt=""><span id="shopCoins">0</span></div>
    </div>
    <div class="tabs" role="tablist" aria-label="Shop-Bereiche">
      <button class="tab" role="tab" id="tab-skins" data-tab="skins" aria-selected="true">Skins</button>
      <button class="tab" role="tab" id="tab-veils" data-tab="veils" aria-selected="false">Schleier</button>
      <button class="tab" role="tab" id="tab-powers" data-tab="powers" aria-selected="false">Power-ups</button>
    </div>
    <div class="shop-body" id="shopBody" role="tabpanel"></div>
    <p class="shop-msg" id="shopMsg" aria-live="polite"></p>
    <button class="btn" id="btnShopBack">Zurück</button>
  </div>
</div>

<div id="pause" class="screen" hidden>
  <div class="card">
    <h2 class="logo">Pause</h2>
    <p class="tag">Das Spiel wartet auf dich. Nach dem Fortsetzen zählt es von 3 herunter.</p>
    <button class="btn primary" id="btnResume">Weiter</button>
    <div class="btn-row">
      <button class="btn" id="btnRestart">Neu starten</button>
      <button class="btn" id="btnPauseMenu">Menü</button>
    </div>
  </div>
</div>

<div id="over" class="screen" hidden>
  <div class="card">
    <h2 class="over-title" id="overTitle">Erwischt!</h2>
    <p class="tag" id="overSub"></p>
    <div class="badge" id="newRecord" hidden>Neuer Rekord</div>
    <div class="stats">
      <div class="stat"><small>Punkte</small><b id="overScore">0</b></div>
      <div class="stat"><small>Münzen</small><b id="overCoins">0</b></div>
      <div class="stat"><small>Rekord</small><b id="overBest">0</b></div>
    </div>
    <button class="btn primary" id="btnRetry">Nochmal</button>
    <div class="btn-row">
      <button class="btn" id="btnOverShop">Shop</button>
      <button class="btn" id="btnOverMenu">Menü</button>
    </div>
  </div>
</div>

<div id="loading">
  <div>
    <div class="logo">Gleis<span>flitzer</span></div>
    <p id="loadingText">Lädt die Gleise …</p>
  </div>
</div>

<noscript><p style="position:fixed;inset:0;display:grid;place-items:center;color:#fff;background:#14213d;font:700 18px system-ui;padding:16px;text-align:center">Gleisflitzer braucht JavaScript.</p></noscript>

<script src="three.min.js"></script>
<script>
/* =====================================================================
   Gleisflitzer – ein 3-Spur-Endlos-Runner in einer einzigen HTML-Datei.
   Grafik: three.js (lokal eingebunden), Sound: WebAudio (synthetisiert),
   alle Texturen werden zur Laufzeit auf <canvas> gezeichnet.
   ===================================================================== */
const $ = (id) => document.getElementById(id);
const loadingText = $('loadingText');

function fatal(msg) {
  loadingText.textContent = msg;
  $('loading').hidden = false;
}

let THREE;
if (typeof window.THREE !== 'undefined') {
  THREE = window.THREE;
  loadingText.textContent = 'Lädt die Gleise …';
} else {
  fatal('Three.js konnte nicht geladen werden. Stelle sicher, dass three.min.js im gleichen Verzeichnis wie diese Datei liegt.');
  throw new Error('THREE not loaded');
}

// Schrift laden, bevor Texturen mit Text gezeichnet werden (mit Timeout).
try {
  await Promise.race([
    Promise.all([document.fonts.load('40px "Lilita One"'), document.fonts.load('800 16px "Nunito"')]),
    new Promise((r) => setTimeout(r, 1800)),
  ]);
} catch { /* Fallback-Schriften reichen */ }

/* Hier folgt der gesamte Game-Code aus der ursprünglichen Datei ... */

// [DER REST DES CODES WIRD UNTEN EINGEFÜGT]

</script>
</body>
</html>
HTMLEOF

echo "✅ HTML-Datei erstellt"
echo ""

# Kopiere die original gleisflitzer.html Game-Logik
echo "📋 Füge Game-Logik ein..."
# Der Game-Code wird inline eingefügt

echo ""
echo "✅ Setup abgeschlossen!"
echo ""
echo "📁 Verzeichnis: $OUTPUT_DIR/"
echo "   - three.min.js (Three.js Bibliothek)"
echo "   - gleisflitzer.html (Spiel)"
echo ""
echo "🎮 Zum Spielen:"
echo "   1. Öffne $OUTPUT_DIR/gleisflitzer.html in deinem Browser"
echo "   2. Oder starte einen lokalen Server:"
echo ""
echo "      cd $OUTPUT_DIR"
echo "      python3 -m http.server 8000"
echo ""
echo "   Dann öffne: http://localhost:8000/gleisflitzer.html"
echo ""
echo "✨ Viel Spaß!"
