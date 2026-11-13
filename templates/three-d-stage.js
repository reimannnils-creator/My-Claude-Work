/* =====================================================================
   Template-Datei: 3D-Bühne  (Template „3D object“)
   ---------------------------------------------------------------------
   Jede Template-Datei in diesem Ordner registriert sich so:
       (window.JellyTemplates = window.JellyTemplates || {}).meinName = { page: function (shell, esc, title) { ... } };
   jelly.html bindet die Datei per <script src="templates/…"> ein und nutzt sie
   statt des eingebauten Fallbacks. Fehlt die Datei, läuft alles wie vorher.

   Die Vorschau läuft in einer Sandbox (srcdoc, ohne eigene Dateien). Darum
   gibt page() ein komplettes HTML-Dokument als String zurück: CSS und das
   JavaScript der Bühne stecken direkt darin.
   ===================================================================== */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});

  var css =
    'body{min-height:100vh;display:grid;grid-template-rows:1fr auto;justify-items:center;padding:4vh 16px 5vh;' +
    'background:radial-gradient(circle at 50% 35%,color-mix(in srgb,var(--accent) 12%,var(--paper)),var(--paper) 70%);overflow:hidden}' +
    '.stage3d{position:relative;width:min(760px,100%);height:56vh;min-height:320px;perspective:1000px;cursor:grab;touch-action:none;user-select:none}' +
    '.stage3d.grab{cursor:grabbing}' +
    '.floor{position:absolute;left:50%;bottom:8%;width:520px;height:520px;margin-left:-260px;border-radius:50%;' +
    'background:repeating-radial-gradient(circle,var(--line) 0 1px,transparent 1px 36px);transform:rotateX(78deg);opacity:.9}' +
    '.shadow{position:absolute;left:50%;bottom:calc(8% + 70px);width:220px;height:46px;margin-left:-110px;border-radius:50%;' +
    'background:radial-gradient(ellipse,rgba(0,0,0,.3),transparent 70%);filter:blur(6px)}' +
    '.obj{position:absolute;left:50%;top:46%;width:0;height:0;transform-style:preserve-3d;--w:170px;--h:170px;--d:170px;transition:--w .3s}' +
    '.f{position:absolute;left:50%;top:50%;display:grid;place-items:center;border:2px solid var(--ink);font:500 18px Georgia,serif;color:#fff;' +
    'background:color-mix(in srgb,var(--accent) 78%,#000 0%)}' +
    '.fr,.bk{width:var(--w);height:var(--h);margin:calc(var(--h)/-2) 0 0 calc(var(--w)/-2)}' +
    '.fr{transform:translateZ(calc(var(--d)/2))}.bk{transform:rotateY(180deg) translateZ(calc(var(--d)/2));background:color-mix(in srgb,var(--accent) 55%,var(--ink))}' +
    '.lf,.rt{width:var(--d);height:var(--h);margin:calc(var(--h)/-2) 0 0 calc(var(--d)/-2)}' +
    '.lf{transform:rotateY(-90deg) translateZ(calc(var(--w)/2));background:color-mix(in srgb,var(--accent) 66%,var(--ink))}' +
    '.rt{transform:rotateY(90deg) translateZ(calc(var(--w)/2));background:color-mix(in srgb,var(--accent) 88%,#fff)}' +
    '.tp,.bt{width:var(--w);height:var(--d);margin:calc(var(--d)/-2) 0 0 calc(var(--w)/-2)}' +
    '.tp{transform:rotateX(90deg) translateZ(calc(var(--h)/2));background:color-mix(in srgb,var(--accent) 60%,#fff)}' +
    '.bt{transform:rotateX(-90deg) translateZ(calc(var(--h)/2));background:color-mix(in srgb,var(--accent) 45%,var(--ink))}' +
    'h1{font-weight:400;font-size:clamp(24px,4vw,40px);letter-spacing:-.02em;text-align:center;margin-top:8px}' +
    '.ctl{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin-top:14px}' +
    '.ctl button{font:500 13.5px system-ui,sans-serif;color:var(--ink);background:var(--card);border:1px solid var(--line);' +
    'border-radius:99px;padding:7px 15px;cursor:pointer;transition:background .15s,border-color .15s}' +
    '.ctl button:hover{border-color:var(--accent)}.ctl button.on{background:var(--accent);border-color:var(--accent);color:#10190a}' +
    '.hint{font:12.5px system-ui,sans-serif;color:var(--muted);text-align:center;margin-top:10px}';

  /* Läuft IM Vorschau-Frame (wird per toString() eingebettet, darf keine äußeren Variablen nutzen) */
  function stageMain() {
    var st = document.querySelector('.stage3d'), obj = st.querySelector('.obj');
    var rx = -22, ry = 32, vx = 0, vy = 0, z = 1, auto = true, drag = false, px = 0, py = 0;
    var SHAPES = { cube: [170, 170, 170], slab: [270, 56, 170], pillar: [90, 280, 90] };
    function apply() { obj.style.transform = 'translateZ(-60px) scale(' + z + ') rotateX(' + rx + 'deg) rotateY(' + ry + 'deg)'; }
    function tick() {
      if (!drag) {
        if (auto) ry += 0.35;
        ry += vy; rx += vx; vx *= 0.93; vy *= 0.93;
        rx = Math.max(-80, Math.min(80, rx));
      }
      apply(); requestAnimationFrame(tick);
    }
    st.addEventListener('pointerdown', function (e) { drag = true; px = e.clientX; py = e.clientY; st.classList.add('grab'); try { st.setPointerCapture(e.pointerId); } catch (x) {} });
    st.addEventListener('pointermove', function (e) {
      if (!drag) return;
      var dx = e.clientX - px, dy = e.clientY - py; px = e.clientX; py = e.clientY;
      ry += dx * 0.5; rx -= dy * 0.5; vy = dx * 0.12; vx = -dy * 0.12;
    });
    function up() { drag = false; st.classList.remove('grab'); }
    st.addEventListener('pointerup', up); st.addEventListener('pointercancel', up);
    st.addEventListener('wheel', function (e) { e.preventDefault(); z = Math.max(0.5, Math.min(2, z - e.deltaY * 0.001)); }, { passive: false });
    function shape(name) {
      var s = SHAPES[name] || SHAPES.cube;
      obj.style.setProperty('--w', s[0] + 'px'); obj.style.setProperty('--h', s[1] + 'px'); obj.style.setProperty('--d', s[2] + 'px');
      document.querySelectorAll('[data-s]').forEach(function (b) { b.classList.toggle('on', b.dataset.s === name); });
    }
    document.querySelectorAll('[data-s]').forEach(function (b) { b.addEventListener('click', function () { shape(b.dataset.s); }); });
    var ab = document.querySelector('[data-a]');
    ab.addEventListener('click', function () { auto = !auto; ab.classList.toggle('on', auto); });
    document.querySelector('[data-r]').addEventListener('click', function () { rx = -22; ry = 32; vx = vy = 0; z = 1; });
    shape('cube'); ab.classList.add('on'); tick();
  }

  T.threeDStage = {
    css: css,
    page: function (shell, esc, title) {
      var body =
        '<div class="stage3d"><div class="floor"></div><div class="shadow"></div><div class="obj">' +
        '<div class="f fr">1</div><div class="f bk">2</div><div class="f lf">3</div><div class="f rt">4</div><div class="f tp">5</div><div class="f bt">6</div></div></div>' +
        '<div><h1>' + esc(title) + '</h1><div class="ctl"><button data-s="cube">Cube</button><button data-s="slab">Slab</button><button data-s="pillar">Pillar</button>' +
        '<button data-a>Auto-rotate</button><button data-r>Reset</button></div><p class="hint">Drag to orbit · scroll to zoom</p></div>' +
        '<script>(' + stageMain.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
