/* Template-Datei: HTML-E-Mail (Template „HTML email“)
   Umschalter Desktop (600 px) / Mobil (375 px), HTML kopieren und als .html herunterladen.
   Registrierung: window.JellyTemplates.emailPage = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'body{background:var(--line);padding:70px 12px 40px;font-family:system-ui,sans-serif}.bar{position:fixed;top:0;left:0;right:0;display:flex;gap:8px;justify-content:center;align-items:center;padding:12px;background:var(--card);border-bottom:1px solid var(--line);z-index:5;flex-wrap:wrap}' +
    '.bar button{font:500 13.5px system-ui;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:99px;padding:7px 15px;cursor:pointer}.bar button:hover,.bar button.on{border-color:var(--accent)}.bar .p{background:var(--accent);border-color:var(--accent);color:#10190a}' +
    '#mail{max-width:600px;margin:0 auto;background:var(--card);border-radius:6px;overflow:hidden;transition:max-width .3s}#mail.m{max-width:375px}' +
    '.hd{background:var(--accent);color:#10190a;padding:36px 32px}.hd small{letter-spacing:.14em;text-transform:uppercase;font-size:11px;opacity:.8}.hd h1{font:400 34px/1.1 Georgia,serif;margin-top:10px}' +
    '.bd{padding:30px 32px}.bd p{line-height:1.65;color:var(--muted);margin-bottom:18px}.bd h2{font:500 22px Georgia,serif;margin-bottom:8px}.bt{display:inline-block;background:var(--ink);color:var(--paper);text-decoration:none;padding:12px 24px;border-radius:calc(var(--radius)*.8);font-weight:600;font-size:14px}' +
    '.ft{padding:20px 32px;text-align:center;font-size:12px;color:var(--muted);border-top:1px solid var(--line)}';
  function main() {
    var $ = function (s) { return document.querySelector(s); };
    $('#dk').onclick = function () { $('#mail').classList.remove('m'); $('#dk').classList.add('on'); $('#mb').classList.remove('on'); };
    $('#mb').onclick = function () { $('#mail').classList.add('m'); $('#mb').classList.add('on'); $('#dk').classList.remove('on'); };
    function html() { var cs = getComputedStyle(document.documentElement); var v = function (n) { return cs.getPropertyValue(n).trim(); }; return '<!doctype html><html><body style="margin:0;background:' + v('--line') + '">' + $('#mail').outerHTML.replace(/ id="mail"| class="m"/g, '') + '</body></html>'; }
    $('#cp').onclick = function () { try { navigator.clipboard.writeText(html()); } catch (e) {} $('#cp').textContent = 'Copied'; setTimeout(function () { $('#cp').textContent = 'Copy HTML'; }, 900); };
    $('#dl').onclick = function () { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([html()], { type: 'text/html' })); a.download = 'email.html'; document.body.appendChild(a); a.click(); a.remove(); };
    $('#dk').classList.add('on');
  }
  T.emailPage = {
    page: function (shell, esc, title) {
      var body =
        '<div class="bar"><button id="dk">Desktop</button><button id="mb">Mobile</button><button class="p" id="cp">Copy HTML</button><button id="dl">Download .html</button></div>' +
        '<div id="mail"><div class="hd"><small>Newsletter · Issue 12</small><h1>' + esc(title) + '</h1></div><div class="bd"><h2>What\'s new</h2><p>Placeholder copy for the main story of this email. Keep it short, clear and scannable.</p><a class="bt" href="#">Read more →</a><h2 style="margin-top:34px">Also this month</h2><p>Another short placeholder paragraph with a second item.</p></div><div class="ft">You are receiving this because you signed up.<br>Unsubscribe · Preferences</div></div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
