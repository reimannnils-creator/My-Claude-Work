/* Template-Datei: Farb- und Schrift-Werkzeug (Template „Color + type pairing“)
   Farbwähler, Harmonie-Paletten, WCAG-Kontrast, Schriftpaare mit Live-Vorschau
   und Export (CSS-Variablen kopieren, tokens.css und palette.json herunterladen).
   Registrierung: window.JellyTemplates.colorType = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'body{padding:5vh 5vw 8vh;font-family:system-ui,sans-serif}h1{font:400 clamp(28px,4.6vw,56px)/1.05 var(--hf,Georgia),serif;letter-spacing:-.02em;margin-bottom:6px}' +
    '.sub{color:var(--muted);margin-bottom:26px}.grid{display:grid;grid-template-columns:minmax(260px,340px) 1fr;gap:28px;align-items:start}@media(max-width:820px){.grid{grid-template-columns:1fr}}' +
    '.panel{border:1px solid var(--line);background:var(--card);border-radius:calc(var(--radius)*1.4);padding:18px;display:grid;gap:14px}' +
    'label{font-size:12.5px;color:var(--muted);display:grid;gap:6px}select,input[type=text]{font:inherit;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:9px 11px}input[type=color]{width:100%;height:44px;border:1px solid var(--line);border-radius:10px;padding:2px;background:var(--paper);cursor:pointer}' +
    '.sw{display:grid;grid-template-columns:repeat(5,1fr);height:150px;border-radius:calc(var(--radius)*1.4);overflow:hidden;border:1px solid var(--line)}.sw button{border:0;cursor:pointer;display:flex;align-items:flex-end;padding:10px;font:12px ui-monospace,monospace;transition:flex .2s}.sw button:hover{filter:brightness(1.08)}' +
    '.row{display:flex;gap:8px;flex-wrap:wrap}.btn{font:500 13.5px system-ui;color:var(--ink);background:var(--card);border:1px solid var(--line);border-radius:99px;padding:8px 16px;cursor:pointer}.btn:hover{border-color:var(--accent)}.btn.p{background:var(--accent);border-color:var(--accent);color:#10190a}' +
    '.spec{margin-top:20px;border:1px solid var(--line);border-radius:calc(var(--radius)*1.4);padding:28px;background:var(--bg2,var(--card));color:var(--tx,var(--ink))}.spec h2{font:400 clamp(26px,4vw,46px)/1.1 var(--hf,Georgia),serif;letter-spacing:-.02em;margin-bottom:10px}.spec p{font:17px/1.65 var(--bf,system-ui),sans-serif;max-width:60ch}' +
    '.spec .cta{display:inline-block;margin-top:14px;padding:10px 20px;border-radius:var(--radius);background:var(--ac,var(--accent));color:var(--on,#fff);font:600 14px var(--bf,system-ui),sans-serif}' +
    '.ct{display:flex;gap:10px;align-items:center;font-size:13.5px}.ct b{font-size:20px}.ok{color:#2e7d32}.no{color:#c62828}';
  function main(title) {
    var $ = function (s) { return document.querySelector(s); }, root = document.documentElement;
    var PAIRS = [['Playfair Display', 'Source Sans 3'], ['DM Serif Display', 'DM Sans'], ['Fraunces', 'Figtree'], ['Lora', 'Work Sans'], ['Space Grotesk', 'Inter Tight'], ['Newsreader', 'Instrument Sans']];
    function h2r(h) { h = h.replace('#', ''); return [0, 2, 4].map(function (i) { return parseInt(h.substr(i, 2), 16); }); }
    function r2h(r, g, b) { return '#' + [r, g, b].map(function (v) { return Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'); }).join(''); }
    function toHsl(hex) { var c = h2r(hex).map(function (v) { return v / 255; }), mx = Math.max.apply(0, c), mn = Math.min.apply(0, c), l = (mx + mn) / 2, d = mx - mn, h = 0, s = 0; if (d) { s = d / (1 - Math.abs(2 * l - 1)); h = mx === c[0] ? ((c[1] - c[2]) / d) % 6 : mx === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, s, l]; }
    function fromHsl(h, s, l) { h = ((h % 360) + 360) % 360; var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0; if (h < 60) { r = c; g = x; } else if (h < 120) { r = x; g = c; } else if (h < 180) { g = c; b = x; } else if (h < 240) { g = x; b = c; } else if (h < 300) { r = x; b = c; } else { r = c; b = x; } return r2h((r + m) * 255, (g + m) * 255, (b + m) * 255); }
    function lum(hex) { var v = h2r(hex).map(function (c) { c /= 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
    function ratio(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
    var pal = [];
    function harmony(base, kind) {
      var hsl = toHsl(base), h = hsl[0], s = hsl[1], l = hsl[2], o = { Complementary: [0, 180, 15, 195, 0], Analogous: [-40, -20, 0, 20, 40], Triad: [0, 120, 240, 60, 180], Monochrome: [0, 0, 0, 0, 0] }[kind];
      return o.map(function (d, i) { return kind === 'Monochrome' ? fromHsl(h, s, [0.18, 0.34, l, 0.7, 0.92][i]) : fromHsl(h + d, s, i === 4 ? Math.min(0.92, l + 0.3) : l + (i % 2 ? -0.06 : 0.04)); });
    }
    function render() {
      pal = harmony($('#base').value, $('#kind').value);
      $('#sw').innerHTML = pal.map(function (c) { return '<button style="background:' + c + ';color:' + (lum(c) > 0.4 ? '#111' : '#fff') + '" data-c="' + c + '" title="Click to copy">' + c + '</button>'; }).join('');
      [].forEach.call(document.querySelectorAll('#sw button'), function (b) { b.onclick = function () { try { navigator.clipboard.writeText(b.dataset.c); } catch (e) {} b.textContent = 'copied'; setTimeout(function () { b.textContent = b.dataset.c; }, 700); }; });
      var bg = pal[4], tx = lum(pal[0]) < 0.25 ? pal[0] : '#141414', ac = pal[2], on = ratio(ac, '#ffffff') >= ratio(ac, '#141414') ? '#ffffff' : '#141414';
      root.style.setProperty('--bg2', bg); root.style.setProperty('--tx', tx); root.style.setProperty('--ac', ac); root.style.setProperty('--on', on);
      var r = ratio(tx, bg), r2 = ratio(on, ac);
      $('#ct').innerHTML = '<b>' + r.toFixed(2) + ':1</b> text on background — <span class="' + (r >= 4.5 ? 'ok' : 'no') + '">' + (r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : 'fails AA') + '</span> · button text <b>' + r2.toFixed(2) + ':1</b> <span class="' + (r2 >= 4.5 ? 'ok' : 'no') + '">' + (r2 >= 4.5 ? 'AA' : 'fails AA') + '</span>';
    }
    function font() {
      var p = PAIRS[+$('#pair').value], id = 'gf'; var l = document.getElementById(id) || document.head.appendChild(Object.assign(document.createElement('link'), { id: id, rel: 'stylesheet' }));
      l.href = 'https://fonts.googleapis.com/css2?family=' + p[0].replace(/ /g, '+') + '&family=' + p[1].replace(/ /g, '+') + '&display=swap';
      root.style.setProperty('--hf', '"' + p[0] + '"'); root.style.setProperty('--bf', '"' + p[1] + '"');
    }
    function tokens() { return ':root{\n' + pal.map(function (c, i) { return '  --color-' + (i + 1) + ': ' + c + ';'; }).join('\n') + '\n  --font-heading: "' + PAIRS[+$('#pair').value][0] + '", serif;\n  --font-body: "' + PAIRS[+$('#pair').value][1] + '", sans-serif;\n}\n'; }
    function save(text, name, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type })); a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
    PAIRS.forEach(function (p, i) { $('#pair').add(new Option(p[0] + ' + ' + p[1], i)); });
    $('#base').oninput = render; $('#kind').onchange = render; $('#pair').onchange = font;
    $('#rand').onclick = function () { $('#base').value = fromHsl(Math.random() * 360, 0.55 + Math.random() * 0.3, 0.42 + Math.random() * 0.12); render(); };
    $('#css').onclick = function () { try { navigator.clipboard.writeText(tokens()); } catch (e) {} $('#css').textContent = 'Copied'; setTimeout(function () { $('#css').textContent = 'Copy CSS variables'; }, 900); };
    $('#dcss').onclick = function () { save(tokens(), 'tokens.css', 'text/css'); };
    $('#djson').onclick = function () { save(JSON.stringify({ colors: pal, fonts: { heading: PAIRS[+$('#pair').value][0], body: PAIRS[+$('#pair').value][1] } }, null, 2), 'palette.json', 'application/json'); };
    $('#base').value = (getComputedStyle(root).getPropertyValue('--accent').trim() || '#5C9422').slice(0, 7); render(); font();
  }
  T.colorType = {
    page: function (shell, esc, title) {
      var body =
        '<h1>' + esc(title) + '</h1><div class="sub">Pick a base color, a harmony and a font pair. Everything below updates live.</div>' +
        '<div class="grid"><div class="panel"><label>Base color<input type="color" id="base" value="#5C9422"></label>' +
        '<label>Harmony<select id="kind"><option>Complementary</option><option>Analogous</option><option>Triad</option><option>Monochrome</option></select></label>' +
        '<label>Font pair<select id="pair"></select></label><div class="row"><button class="btn" id="rand">Shuffle color</button></div>' +
        '<div class="row"><button class="btn p" id="css">Copy CSS variables</button><button class="btn" id="dcss">Download tokens.css</button><button class="btn" id="djson">Download palette.json</button></div></div>' +
        '<div><div class="sw" id="sw"></div><div class="ct" id="ct" style="margin-top:12px"></div>' +
        '<div class="spec"><h2>The quick brown fox jumps over the lazy dog</h2><p>This is a live specimen: heading font, body font, background, text and button color all come from your selection. Contrast is checked against WCAG as you change it.</p><span class="cta">Primary action</span></div></div></div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
