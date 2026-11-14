/* Template-Datei: Animations-Bühne (Template „Animation“)
   Play/Pause, Tempo-Regler, Loop, Zeitleiste zum Scrubben und Neustart – mit der Web Animations API.
   Registrierung: window.JellyTemplates.animationStage = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'html,body{height:100%}body{display:grid;grid-template-rows:1fr auto;overflow:hidden;background:var(--paper);font-family:system-ui,sans-serif}' +
    '.stage{position:relative;overflow:hidden;background:radial-gradient(circle at 50% 45%,color-mix(in srgb,var(--accent) 12%,var(--paper)),var(--paper) 70%)}' +
    '.o{position:absolute;left:50%;top:50%}.c{width:130px;height:130px;margin:-65px 0 0 -65px;border-radius:50%;background:var(--accent)}.q{width:104px;height:104px;margin:-52px 0 0 -52px;background:var(--ink);border-radius:calc(var(--radius)*.6)}' +
    '.t{width:0;height:0;margin:-60px 0 0 -60px;border-left:60px solid transparent;border-right:60px solid transparent;border-bottom:104px solid color-mix(in srgb,var(--accent) 45%,var(--ink))}' +
    '.r{width:200px;height:200px;margin:-100px 0 0 -100px;border-radius:50%;border:3px solid var(--accent);background:none}' +
    'h1{position:absolute;left:0;right:0;bottom:7%;text-align:center;font:400 clamp(22px,3.8vw,40px) Georgia,serif;letter-spacing:-.01em}' +
    '.ctl{display:flex;gap:12px;align-items:center;padding:12px 18px;border-top:1px solid var(--line);background:var(--card);font-size:13.5px;flex-wrap:wrap}' +
    '.ctl button{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:99px;padding:7px 16px;cursor:pointer;font:500 13.5px system-ui}.ctl button:hover,.ctl button.on{border-color:var(--accent)}.ctl .p{background:var(--accent);border-color:var(--accent);color:#10190a}' +
    '#tl{flex:1;min-width:160px;accent-color:var(--accent)}label{display:flex;gap:8px;align-items:center;color:var(--muted)}input[type=range]{accent-color:var(--accent)}';
  function main() {
    var $ = function (s) { return document.querySelector(s); }, D = 4200, A = [];
    function mk(sel, kf, o) { A.push($(sel).animate(kf, Object.assign({ duration: D, iterations: Infinity, easing: 'ease-in-out', fill: 'both' }, o || {}))); }
    mk('.c', [{ transform: 'translate(-220px,40px) scale(1)' }, { transform: 'translate(220px,-50px) scale(.65)' }, { transform: 'translate(-220px,40px) scale(1)' }]);
    mk('.q', [{ transform: 'translate(0,-90px) rotate(0)', borderRadius: '10%' }, { transform: 'translate(0,-90px) rotate(180deg)', borderRadius: '50%' }, { transform: 'translate(0,-90px) rotate(360deg)', borderRadius: '10%' }]);
    mk('.t', [{ transform: 'translate(180px,110px) rotate(0)' }, { transform: 'translate(-150px,80px) rotate(200deg)' }, { transform: 'translate(180px,110px) rotate(360deg)' }]);
    mk('.r', [{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(1.9)', opacity: 0 }], { easing: 'ease-out' });
    var playing = true, play = $('#pp'), tl = $('#tl'), sp = $('#sp'), lp = $('#lp'), loop = true;
    function tick() { if (playing) { var t = (A[0].currentTime || 0) % D; tl.value = Math.round(t / D * 1000); } requestAnimationFrame(tick); }
    play.onclick = function () { playing = !playing; A.forEach(function (a) { playing ? a.play() : a.pause(); }); play.textContent = playing ? 'Pause' : 'Play'; };
    tl.oninput = function () { A.forEach(function (a) { a.pause(); a.currentTime = tl.value / 1000 * D; }); playing = false; play.textContent = 'Play'; };
    sp.oninput = function () { A.forEach(function (a) { a.playbackRate = +sp.value; }); $('#spv').textContent = sp.value + '×'; };
    lp.onclick = function () { loop = !loop; lp.classList.toggle('on', loop); A.forEach(function (a) { a.effect.updateTiming({ iterations: loop ? Infinity : 1 }); if (!loop) { a.currentTime = 0; a.play(); } }); };
    $('#rs').onclick = function () { A.forEach(function (a) { a.currentTime = 0; a.play(); }); playing = true; play.textContent = 'Pause'; };
    lp.classList.add('on'); tick();
  }
  T.animationStage = {
    page: function (shell, esc, title) {
      var body =
        '<div class="stage"><div class="o r"></div><div class="o c"></div><div class="o q"></div><div class="o t"></div><h1>' + esc(title) + '</h1></div>' +
        '<div class="ctl"><button class="p" id="pp">Pause</button><button id="rs">Restart</button><button id="lp">Loop</button>' +
        '<input type="range" id="tl" min="0" max="1000" value="0"><label>Speed <input type="range" id="sp" min="0.25" max="3" step="0.25" value="1"><span id="spv">1×</span></label></div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
