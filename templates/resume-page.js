/* Template-Datei: Lebenslauf (Template „Résumé“)
   Direkt im Dokument bearbeitbar, Akzentfarbe wählbar, Druck/PDF und Download als HTML.
   Registrierung: window.JellyTemplates.resumePage = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'body{padding:5vh 16px 12vh;background:var(--paper);font-family:Georgia,serif}.r{max-width:820px;margin:0 auto;background:var(--card);border:1px solid var(--line);padding:56px 60px;display:grid;grid-template-columns:210px 1fr;gap:40px;border-radius:4px;box-shadow:0 24px 50px -30px rgba(0,0,0,.3)}' +
    '@media(max-width:720px){.r{grid-template-columns:1fr;padding:30px 24px}}' +
    'h1{grid-column:1/-1;font-weight:400;font-size:46px;letter-spacing:-.02em;border-bottom:2px solid var(--accent);padding-bottom:18px}h1 small{display:block;font:14px system-ui;color:var(--muted);letter-spacing:.08em;text-transform:uppercase;margin-top:8px}' +
    'h3{font:600 12px system-ui;letter-spacing:.12em;text-transform:uppercase;color:var(--accent);margin-bottom:10px}p{font-size:15px;line-height:1.6;margin-bottom:14px}.m b{font-weight:500;font-size:18px;display:block}.m small{color:var(--muted);font:13px system-ui}' +
    '.sk{display:flex;flex-wrap:wrap;gap:6px}.sk i{font:12px system-ui;font-style:normal;border:1px solid var(--line);padding:3px 9px;border-radius:99px}' +
    '.tools{position:fixed;left:0;right:0;bottom:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap;font:13px system-ui,sans-serif}.tools button,.tools label{background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:99px;padding:8px 16px;cursor:pointer;display:inline-flex;gap:8px;align-items:center;box-shadow:0 6px 20px -10px rgba(0,0,0,.4)}.tools button:hover{border-color:var(--accent)}.tools .p{background:var(--accent);border-color:var(--accent);color:#10190a}.tools input{width:20px;height:20px;border:0;padding:0;background:none}' +
    '[contenteditable=true]{outline:1px dashed color-mix(in srgb,var(--accent) 70%,transparent);outline-offset:3px}@media print{.tools{display:none}body{padding:0}.r{box-shadow:none;border:0}}';
  function main() {
    var $ = function (s) { return document.querySelector(s); }, ed = false;
    $('#ed').onclick = function () { ed = !ed; document.querySelectorAll('.r h1,.r p,.r b,.r small,.r i,.r h3').forEach(function (e) { e.contentEditable = ed; }); $('#ed').textContent = ed ? 'Done editing' : 'Edit text'; };
    $('#pr').onclick = function () { window.print(); };
    $('#ac').oninput = function (e) { document.documentElement.style.setProperty('--accent', e.target.value); };
    $('#dl').onclick = function () { var c = document.documentElement.cloneNode(true); c.querySelectorAll('.tools,script,[contenteditable]').forEach(function (n) { n.hasAttribute('contenteditable') ? n.removeAttribute('contenteditable') : n.remove(); }); var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['<!doctype html>\n' + c.outerHTML], { type: 'text/html' })); a.download = 'resume.html'; document.body.appendChild(a); a.click(); a.remove(); };
  }
  T.resumePage = {
    page: function (shell, esc, title) {
      var body =
        '<div class="r"><h1>' + esc(title) + '<small>Product designer</small></h1>' +
        '<div class="side"><h3>Contact</h3><p>name@example.com<br>+00 000 000 00</p><h3>Skills</h3><div class="sk"><i>Research</i><i>Prototyping</i><i>Systems</i><i>Motion</i></div></div>' +
        '<div class="m"><h3>Experience</h3><p><b>Senior Designer, Studio One</b><small>2022 — now</small><br>Placeholder text about responsibilities and results.</p><p><b>Designer, Agency Two</b><small>2019 — 2022</small><br>Placeholder text about responsibilities and results.</p><h3>Education</h3><p><b>BA Design</b><small>2015 — 2019</small></p></div></div>' +
        '<div class="tools"><button class="p" id="ed">Edit text</button><label>Accent <input type="color" id="ac" value="#5C9422"></label><button id="pr">Print / PDF</button><button id="dl">Download HTML</button></div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
