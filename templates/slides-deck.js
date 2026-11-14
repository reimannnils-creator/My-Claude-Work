/* Template-Datei: Präsentation (Template „Slides“)
   Pfeiltasten/Klick zum Blättern, Übersicht (G), Vollbild (F), Drucken/PDF (P).
   Registrierung: window.JellyTemplates.slidesDeck = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'html,body{height:100%}body{display:grid;place-items:center;overflow:hidden;background:var(--paper)}' +
    '.deck{position:relative;width:min(96vw,calc(88vh*16/9));aspect-ratio:16/9}' +
    '.s{position:absolute;inset:0;border-radius:calc(var(--radius)*1.4);background:var(--card);border:1px solid var(--line);padding:6%;display:flex;flex-direction:column;justify-content:center;opacity:0;transform:translateX(30px);pointer-events:none;transition:.45s cubic-bezier(.2,.8,.2,1);overflow:hidden}' +
    '.s.on{opacity:1;transform:none;pointer-events:auto}.s.prev{transform:translateX(-30px)}' +
    '.s h1{font:400 clamp(26px,5vw,64px)/1.05 Georgia,serif;letter-spacing:-.02em}.s h3{font:500 clamp(20px,2.6vw,34px) Georgia,serif;margin-bottom:12px}.s p,.s li{font:clamp(13px,1.6vw,20px)/1.6 system-ui,sans-serif;color:var(--muted)}.s ul{padding-left:1.2em}' +
    '.s.a{background:var(--accent);color:#10190a;border:0}.s.a p{color:#10190acc}.s.a:after{content:"";position:absolute;right:-8%;bottom:-32%;width:48%;aspect-ratio:1;border-radius:50%;background:#ffffff40}' +
    '.big{font:400 clamp(60px,12vw,150px)/1 Georgia,serif;color:var(--accent);letter-spacing:-.04em}.chart{display:flex;gap:10px;align-items:flex-end;height:60%}.chart i{flex:1;background:var(--accent);border-radius:5px 5px 0 0;opacity:.85}' +
    '.nav{position:fixed;bottom:12px;left:0;right:0;display:flex;justify-content:center;align-items:center;gap:10px;font:13px system-ui,sans-serif;color:var(--muted)}.nav button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:6px 14px;cursor:pointer}.nav button:hover{border-color:var(--accent)}' +
    '.dots{display:flex;gap:6px}.dots i{width:7px;height:7px;border-radius:50%;background:var(--line);cursor:pointer}.dots i.on{background:var(--accent)}' +
    'body.ov{overflow:auto;place-items:start}body.ov .deck{width:auto;aspect-ratio:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:18px;padding:24px;width:100%}body.ov .s{position:relative;aspect-ratio:16/9;opacity:1;transform:none;pointer-events:auto;cursor:pointer;font-size:.5em}body.ov .nav{display:none}' +
    '@media print{body{display:block;overflow:visible}.deck{width:100%;aspect-ratio:auto}.s{position:relative;opacity:1;transform:none;aspect-ratio:16/9;page-break-after:always;border-radius:0}.nav{display:none}}';
  function main() {
    var S = [].slice.call(document.querySelectorAll('.s')), dots = document.querySelector('.dots'), i = 0, cnt = document.getElementById('cnt');
    S.forEach(function (_, n) { var d = document.createElement('i'); d.onclick = function () { go(n); }; dots.appendChild(d); });
    function go(n) { i = Math.max(0, Math.min(S.length - 1, n)); S.forEach(function (s, k) { s.classList.toggle('on', k === i); s.classList.toggle('prev', k < i); }); [].forEach.call(dots.children, function (d, k) { d.classList.toggle('on', k === i); }); cnt.textContent = (i + 1) + ' / ' + S.length; }
    function ov() { document.body.classList.toggle('ov'); }
    document.getElementById('pv').onclick = function () { go(i - 1); }; document.getElementById('nx').onclick = function () { go(i + 1); };
    document.getElementById('ov').onclick = ov; document.getElementById('fs').onclick = function () { (document.documentElement.requestFullscreen || function () {}).call(document.documentElement); };
    document.getElementById('pr').onclick = function () { window.print(); };
    S.forEach(function (s, k) { s.addEventListener('click', function () { if (document.body.classList.contains('ov')) { ov(); go(k); } }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') { e.preventDefault(); go(i + 1); } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') go(i - 1); else if (e.key === 'g' || e.key === 'G') ov(); else if (e.key === 'f' || e.key === 'F') document.getElementById('fs').click(); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(S.length - 1); });
    go(0);
  }
  T.slidesDeck = {
    page: function (shell, esc, title) {
      var bars = [30, 42, 55, 48, 70, 88].map(function (h) { return '<i style="height:' + h + '%"></i>'; }).join('');
      var body =
        '<div class="deck">' +
        '<section class="s a"><h1>' + esc(title) + '</h1><p style="margin-top:12px">Pitch deck · 2026</p></section>' +
        '<section class="s"><h3>Why now</h3><ul><li>Placeholder point one</li><li>Placeholder point two</li><li>Placeholder point three</li></ul></section>' +
        '<section class="s"><h3>Growth</h3><div class="chart">' + bars + '</div></section>' +
        '<section class="s"><div class="big">3.4×</div><p>Placeholder headline number</p></section>' +
        '<section class="s a"><h1>Thank you</h1><p style="margin-top:12px">Questions?</p></section></div>' +
        '<div class="nav"><button id="pv">←</button><div class="dots"></div><span id="cnt"></span><button id="nx">→</button><button id="ov">Overview (G)</button><button id="fs">Fullscreen (F)</button><button id="pr">PDF</button></div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
