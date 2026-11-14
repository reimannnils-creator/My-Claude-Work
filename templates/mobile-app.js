/* Template-Datei: klickbarer Mobile-App-Prototyp (Template „Mobile app design“)
   Vier Screens mit Tab-Leiste, Bottom-Sheet, Filter-Chips, Kartenwechsel und Schaltern.
   Registrierung: window.JellyTemplates.mobileApp = { page(shell, esc, title) } */
(function (g) {
  'use strict';
  var T = (g.JellyTemplates = g.JellyTemplates || {});
  var css =
    'body{min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 30%,color-mix(in srgb,var(--accent) 12%,var(--paper)),var(--paper) 70%);font-family:system-ui,sans-serif}' +
    '.phone{position:relative;width:330px;height:660px;border-radius:46px;border:10px solid var(--ink);background:var(--card);overflow:hidden;box-shadow:0 34px 70px -30px rgba(0,0,0,.45)}' +
    '.phone:before{content:"";position:absolute;top:8px;left:50%;width:92px;height:22px;margin-left:-46px;border-radius:12px;background:var(--ink);z-index:6}' +
    '.scr{position:absolute;inset:0 0 70px;padding:44px 18px 12px;overflow:auto;opacity:0;pointer-events:none;transform:translateY(10px);transition:.3s}.scr.on{opacity:1;pointer-events:auto;transform:none}' +
    '.scr small{color:var(--muted);font-size:13px}.scr h2{font:500 27px/1.1 Georgia,serif;letter-spacing:-.02em;margin:2px 0 16px}' +
    '.bal{background:var(--accent);color:#10190a;border-radius:calc(var(--radius)*1.7);padding:18px;margin-bottom:14px}.bal b{display:block;font:500 34px Georgia,serif;margin:4px 0 12px}' +
    '.qa{display:flex;gap:8px}.qa button{flex:1;border:0;border-radius:calc(var(--radius)*1.1);padding:9px 0;background:#ffffff66;color:inherit;font:500 13px system-ui;cursor:pointer}.qa button:active{transform:scale(.96)}' +
    '.chips{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}.chips button{border:1px solid var(--line);background:none;color:var(--ink);border-radius:99px;padding:5px 12px;font:13px system-ui;cursor:pointer}.chips button.on{background:var(--ink);color:var(--paper);border-color:var(--ink)}' +
    '.li{display:flex;align-items:center;gap:12px;padding:11px 0;border-bottom:1px solid var(--line);font-size:15px;cursor:pointer}.li i{width:34px;height:34px;border-radius:50%;background:color-mix(in srgb,var(--accent) 25%,var(--card))}.li span{margin-left:auto;color:var(--muted)}' +
    '.bars{display:flex;gap:8px;align-items:flex-end;height:120px;margin:8px 0 14px}.bars i{flex:1;border-radius:6px 6px 0 0;background:var(--accent);opacity:.85;transition:height .5s}' +
    '.cardx{height:170px;border-radius:calc(var(--radius)*1.8);padding:18px;color:#fff;background:linear-gradient(135deg,var(--ink),color-mix(in srgb,var(--accent) 55%,var(--ink)));display:flex;flex-direction:column;justify-content:space-between;cursor:pointer;transition:transform .4s}.cardx.f{transform:rotateX(8deg) scale(.97)}' +
    '.row{display:flex;justify-content:space-between;align-items:center;padding:13px 0;border-bottom:1px solid var(--line);font-size:15px}' +
    '.tg{width:40px;height:23px;border-radius:99px;background:var(--line);position:relative;cursor:pointer;transition:.2s}.tg:after{content:"";position:absolute;left:2px;top:2px;width:19px;height:19px;border-radius:50%;background:#fff;transition:.2s}.tg.on{background:var(--accent)}.tg.on:after{transform:translateX(17px)}' +
    '.tabs{position:absolute;left:12px;right:12px;bottom:12px;display:flex;justify-content:space-around;padding:8px;border-radius:26px;background:var(--ink);z-index:5}' +
    '.tabs button{border:0;background:none;color:var(--paper);opacity:.55;font:500 11.5px system-ui;padding:8px 10px;border-radius:18px;cursor:pointer;transition:.2s}.tabs button.on{opacity:1;background:color-mix(in srgb,var(--paper) 16%,transparent)}' +
    '.sheet{position:absolute;left:0;right:0;bottom:0;background:var(--card);border-radius:26px 26px 0 0;padding:22px 20px 90px;transform:translateY(105%);transition:.35s cubic-bezier(.2,.8,.2,1);z-index:7;box-shadow:0 -20px 50px rgba(0,0,0,.25)}.sheet.on{transform:none}' +
    '.sheet button{width:100%;margin-top:14px;border:0;border-radius:calc(var(--radius)*1.2);padding:12px;background:var(--accent);color:#10190a;font:600 15px system-ui;cursor:pointer}' +
    '.hint{position:fixed;bottom:12px;left:0;right:0;text-align:center;font-size:12.5px;color:var(--muted)}';
  function main(title) {
    var $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s) { return [].slice.call(document.querySelectorAll(s)); };
    $$('.tabs button').forEach(function (b) { b.onclick = function () { $$('.tabs button').forEach(function (x) { x.classList.toggle('on', x === b); }); $$('.scr').forEach(function (s) { s.classList.toggle('on', s.id === b.dataset.t); }); $('.sheet').classList.remove('on'); }; });
    var items = [['Coffee', 'food', 4.2], ['Groceries', 'food', 38.9], ['Metro pass', 'travel', 24], ['Train ticket', 'travel', 61.5], ['Streaming', 'fun', 12.99], ['Concert', 'fun', 55]], flt = 'all';
    function list() { $('#list').innerHTML = items.filter(function (i) { return flt === 'all' || i[1] === flt; }).map(function (i, n) { return '<div class="li" data-n="' + items.indexOf(i) + '"><i></i>' + i[0] + '<span>−$' + i[2].toFixed(2) + '</span></div>'; }).join(''); $$('#list .li').forEach(function (l) { l.onclick = function () { var i = items[+l.dataset.n]; $('#sh-t').textContent = i[0]; $('#sh-d').textContent = i[1] + ' · −$' + i[2].toFixed(2); $('.sheet').classList.add('on'); }; }); }
    $$('.chips button').forEach(function (b) { b.onclick = function () { flt = b.dataset.f; $$('.chips button').forEach(function (x) { x.classList.toggle('on', x === b); }); list(); }; });
    $('#sh-x').onclick = function () { $('.sheet').classList.remove('on'); };
    $$('.tg').forEach(function (t) { t.onclick = function () { t.classList.toggle('on'); }; });
    var cards = [['•••• 4821', 'Debit'], ['•••• 1190', 'Credit'], ['•••• 7733', 'Virtual']], ci = 0; function card() { $('#cn').textContent = cards[ci][0]; $('#ct').textContent = cards[ci][1]; var c = $('.cardx'); c.classList.add('f'); setTimeout(function () { c.classList.remove('f'); }, 200); }
    $('.cardx').onclick = function () { ci = (ci + 1) % cards.length; card(); }; card();
    $$('.bars i').forEach(function (b, i) { b.style.height = [40, 70, 52, 92, 64, 100, 76][i] + '%'; });
    list();
  }
  T.mobileApp = {
    page: function (shell, esc, title) {
      var body =
        '<div class="phone">' +
        '<section class="scr on" id="home"><small>Good morning</small><h2>' + esc(title) + '</h2><div class="bal"><small>Balance</small><b>$12,480.20</b><div class="qa"><button>Send</button><button>Request</button><button>Top up</button></div></div><small>Recent</small><div class="li"><i></i>Coffee<span>−$4.20</span></div><div class="li"><i></i>Salary<span style="color:var(--accent)">+$2,400</span></div></section>' +
        '<section class="scr" id="act"><small>This week</small><h2>Activity</h2><div class="bars"><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="chips"><button class="on" data-f="all">All</button><button data-f="food">Food</button><button data-f="travel">Travel</button><button data-f="fun">Fun</button></div><div id="list"></div></section>' +
        '<section class="scr" id="cards"><small>Tap the card</small><h2>Cards</h2><div class="cardx"><span id="ct">Debit</span><b id="cn" style="font:500 22px Georgia,serif;letter-spacing:.08em">•••• 4821</b></div><div class="row" style="margin-top:14px">Freeze card<div class="tg"></div></div><div class="row">Online payments<div class="tg on"></div></div></section>' +
        '<section class="scr" id="me"><small>Account</small><h2>Profile</h2><div class="row">Notifications<div class="tg on"></div></div><div class="row">Face ID<div class="tg on"></div></div><div class="row">Round-ups<div class="tg"></div></div></section>' +
        '<div class="sheet"><small style="color:var(--muted)">Transaction</small><h2 id="sh-t" style="font:500 26px Georgia,serif;margin:4px 0">—</h2><p id="sh-d" style="color:var(--muted)"></p><button id="sh-x">Done</button></div>' +
        '<nav class="tabs"><button class="on" data-t="home">Home</button><button data-t="act">Activity</button><button data-t="cards">Cards</button><button data-t="me">Profile</button></nav></div>' +
        '<div class="hint">Clickable prototype · try the tabs, filters, the card and the toggles</div>' +
        '<script>(' + main.toString() + ')()<\/script>';
      return shell(title, css, body);
    }
  };
})(window);
