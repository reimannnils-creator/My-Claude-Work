// Toast 1 – nach Vorlage „Toast 1“ (Karte, Pixel-Haken, Meta-Zeile, Pixel-Fortschrittsleiste auf Canvas).
// Hell und dunkel über CSS-Variablen in app.css (.tst1-toast). Mehrere Toasts stapeln sich in #toasts.
const COLORS = { B: '#7BA3C9', C: '#C8D1D6', K: '#E2EC74', G: '#58C35A', M: '#A9DDA0', W: '#CFE58E' };
const GRID = ["BCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKCKBKCKKKCKKKGKKKGKKKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKKKGKKKGKKKCKKKCKCKCKBKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCKCBCBCBWBWBWBWBWBWBWBWMWBWMWMWWWMWWWMWWWMWWWMWWWMWWW", "WBWBWBCBWBCBWBCBCBCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKCKGKGKGKGKGKGKGKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKGKGKGKGKGKGKGKGKGKCKGKCKGKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBCBCBCBCBCBWBCBWBWBWBWBWCWBWCWBWWWMWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "BCBCBCBCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKGKKKGKKKGKKKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKKKGKGKGKGKCKCKCKCKCKCKCKCKCKCKCKCKCKCBCKCBCBCBCBCBCBCBCBCBWBWBWBWBWBWBWBWMWMWMWMWWWMWWWMWWWWWWWWWWWWWWWWW", "WBWCWBWCCBWCCBCBCBCCCBCBCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKGKGKGKGKGKGKGKGKGKGKGKKKGKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKGKGKGKGKGKGKGKCKGKCKGKCKCKCKCKCKCKCKCKCKCKCBCKCBCBCBCBCCCBCBCBCCCBWBCBWCWBWCWBWCWBWCWBWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "BWBCBCBCBCKCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKCKKKCKGKCKKKGKKKGKKKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKKKGKKKCKGKCKBKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBCBCBWBWBWBWBWBWBWBWMWBWMWMWMWMWWWMWWWMWWWMWWWMWWW", "WCWBWBWBWCCBWBCBCBCBCBCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKGKGKGKGKGKGKGKGKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKGKGKGKGKGKGKGKGKGKCKGKCKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBCBCBCBWBCBWBWBWCWBWCWBWCWBWWWBWWWMWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "BWBWBCBCBCBCBCBCBCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKGKGKGKGKGKGKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKGKGKKKCKGKCKGKCKCKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBCBCBWBCBWBWBWBWBWBWBWBWMWMWMWMWWWMWWWMWWWWWWWWWWWWW", "WBWCWBWCWBWCCBWCCBCCCBCCCBCBCBWBCBCBCKWBCKCKCKCKCKCKCKWKCKCKGKWKGKGKGKGKGKGKGKWKGKGKKKWKKKGKKKGKKKKKKKWKKKKKKKWKKKKKKKWKKKGKGKWKGKGKGKGKGKGKGKCKGKCKGKWKCKCKCKWKCKCKCKCBCKCBCKCBCBCBCBCCCBCBCBWCCBWCWBWCWBWCWBWCWCWWWCWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "BWBCBCBCBCBCBCKCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKCKKKCKKKGKKKGKKKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKKKCKKKCKKKCKCKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBWBCBWBWBWBWBWBWBWBWMWMWMWMWMWMWWWMWWWMWWWMWWW", "WCWBWCWBWBWBWBCBCBCBCBCBCBCBCBCKCBCKCBCKCKCKCKCKCKCKCKCKCKCKCKGKCKGKGKGKGKGKGKGKGKGKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKGKGKGKGKGKGKGKGKGKCKGKCKCKCKCKCKCKCKCKCKCKCBCKCBCBCBCBCBCBCBCBCBCBWBCBWBWBWCWBWCWBWCWBWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW", "BWBWBCBCBCBCBCBCBCBCKCBCKCBCKCKCKCKCKCKCKCKCKCKCKGKCKGKCKKKGKKKGKKKGKKKGKKKGKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKKGKKKGKKKGKKKGKGKGKKKCKGKCKGKCKCKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCBWBCBWBCBWBWBWBWBWBWMWBWWWMWMWMWWWMWWWMWWWWWWWWW", "WBWCWBWCWBWCWBWCCBWCCBCBCBCCCBCBCBCBCKCBCKCBCKCKCKCKCKCKCKCKCKCKGKCKGKGKGKGKGKGKGKGKGKGKKKGKKKGKKKKKKKKKKKKKKKKKKKGKKKGKKKGKGKGKGKGKGKGKGKGKGKGKGKCKGKCKCKCKCKCKCKCKCKCKCKCBCKCBCKCBCBCBCBCCCBCBCBWCCBWBWBWCWBWCWBWCWCWWWCWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWWW"];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const hash = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const COLS = GRID[0].length, ROWS = GRID.length;
const CELLS = (() => { const c = []; for (let y = 0; y < ROWS; y++) for (let x = 0; x < GRID[y].length; x++) { const key = GRID[y].charAt(x); if (!COLORS[key]) continue; const t = x / (COLS - 1), b = (BAYER[(y % 4) * 4 + (x % 4)] + 0.5) / 16; c.push({ x, y, k: key, gone: t + (hash(x, y) * 0.5 + b * 0.5 - 0.5) * 0.12 }); } return c; })();

const CHECK = '<svg class="tst1-ck-pixel" viewBox="0 0 11 11" shape-rendering="crispEdges"><rect x="1" y="5" width="1" height="1" class="tst1-ck-a"/><rect x="1" y="6" width="1" height="1" class="tst1-ck-a"/><rect x="2" y="6" width="1" height="1" class="tst1-ck-a"/><rect x="2" y="7" width="1" height="1" class="tst1-ck-a"/><rect x="3" y="7" width="1" height="1" class="tst1-ck-a"/><rect x="3" y="8" width="1" height="1" class="tst1-ck-a"/><rect x="4" y="8" width="1" height="1" class="tst1-ck-a"/><rect x="4" y="9" width="1" height="1" class="tst1-ck-b"/><rect x="5" y="8" width="1" height="1" class="tst1-ck-b"/><rect x="5" y="7" width="1" height="1" class="tst1-ck-a"/><rect x="6" y="7" width="1" height="1" class="tst1-ck-b"/><rect x="6" y="6" width="1" height="1" class="tst1-ck-a"/><rect x="7" y="6" width="1" height="1" class="tst1-ck-b"/><rect x="7" y="5" width="1" height="1" class="tst1-ck-b"/><rect x="8" y="5" width="1" height="1" class="tst1-ck-b"/><rect x="8" y="4" width="1" height="1" class="tst1-ck-b"/><rect x="9" y="4" width="1" height="1" class="tst1-ck-b"/><rect x="9" y="3" width="1" height="1" class="tst1-ck-b"/><rect x="10" y="3" width="1" height="1" class="tst1-ck-b"/><rect x="10" y="2" width="1" height="1" class="tst1-ck-b"/></svg>';
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const EXIT_MS = 300;

export function showToast(msg, { ms = 4000, meta = 'Hinweis', when = 'Gerade eben', host = document.getElementById('toasts') } = {}) {
  const toast = document.createElement('div');
  toast.className = 'tst1-toast'; toast.setAttribute('role', 'status'); toast.setAttribute('aria-live', 'polite');
  toast.innerHTML = `<div class="tst1-card"><span class="tst1-icon" aria-hidden="true">${CHECK}</span><div class="tst1-text"><p class="tst1-msg"></p><span class="tst1-meta"></span></div><button class="tst1-close" type="button" aria-label="Benachrichtigung schließen">${X}</button><canvas class="tst1-bar" aria-hidden="true"></canvas></div>`;
  toast.querySelector('.tst1-msg').textContent = msg;
  const m = toast.querySelector('.tst1-meta'); m.append(document.createTextNode(meta)); const dot = document.createElement('span'); dot.className = 'tst1-light'; dot.setAttribute('aria-hidden', 'true'); m.append(dot, document.createTextNode(when));
  toast.classList.add('is-entering');
  host.append(toast); while (host.children.length > 4) host.firstChild.remove();
  const canvas = toast.querySelector('.tst1-bar'), ctx = canvas.getContext('2d'); let p = 0, cw = 1, ch = 1;
  const draw = progress => {
    p = progress; const edge = 1.08 - p * 1.16; ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const c of CELLS) { if (c.gone >= edge) continue; const x0 = Math.round(c.x * cw), y0 = Math.round(c.y * ch); ctx.fillStyle = COLORS[c.k]; ctx.fillRect(x0, y0, Math.round((c.x + 1) * cw) - x0, Math.round((c.y + 1) * ch) - y0); }
  };
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; const dpr = window.devicePixelRatio || 1; canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); cw = canvas.width / COLS; ch = canvas.height / ROWS; draw(p); };
  size(); const ro = window.ResizeObserver ? new ResizeObserver(size) : null; ro?.observe(canvas);
  let elapsed = 0, start = 0, raf = 0, paused = false, gone = false;
  const tick = () => { const t = elapsed + (Date.now() - start); if (t >= ms) { draw(1); dismiss(); return; } draw(t / ms); raf = requestAnimationFrame(tick); };
  const run = () => { cancelAnimationFrame(raf); start = Date.now(); raf = requestAnimationFrame(tick); };
  const hold = () => { if (start) elapsed += Date.now() - start; start = 0; cancelAnimationFrame(raf); };
  function dismiss() { if (gone) return; gone = true; hold(); toast.classList.remove('is-entering'); toast.classList.add('is-leaving'); setTimeout(() => { ro?.disconnect(); toast.remove(); }, EXIT_MS); }
  const pause = () => { if (paused || gone) return; paused = true; hold(); };
  const resume = () => { if (!paused || gone) return; paused = false; run(); };
  toast.addEventListener('mouseenter', pause);
  toast.addEventListener('mouseleave', () => { if (!toast.contains(document.activeElement)) resume(); });
  toast.addEventListener('focusin', pause);
  toast.addEventListener('focusout', e => { if (!toast.contains(e.relatedTarget) && !toast.matches(':hover')) resume(); });
  toast.addEventListener('animationend', () => toast.classList.remove('is-entering'));
  toast.querySelector('.tst1-close').addEventListener('click', () => { paused = false; dismiss(); });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { draw(0); setTimeout(dismiss, ms); } else run();
  return { dismiss };
}
