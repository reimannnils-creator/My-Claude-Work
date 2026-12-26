// OpenSites · Website-Baukasten (Referenz: SharePoint-Seiten, Sway; P1 aus docs/recherche/m365-sharepoint-sites.md)
// Mehrere Seiten mit Navigation; Titelbereich; Abschnitte (1/2/3 Spalten, Drittel links/rechts, volle Breite); Webparts: Text, Bild, Galerie,
// Hero (bis 5 Elemente, Kacheln/Ebenen), Schnelllinks (Kompakt, Raster, Schaltflächen, Liste, Filmstreifen), Video, Einbetten, Schaltfläche,
// Zitat, Kennzahlen, Trenner, Abstand, Kontakt. Design (Farben, Schrift, Kopfzeile), Vorschau Desktop/Tablet/Mobil, Entwurf/Veröffentlichen,
// Export als HTML (eine Seite) oder ZIP (alle Seiten). Ohne Server und ohne Konto.
import { B, M, S, NUM, CL, T, ask, createApp, $, $$, esc, ic, uid, zip, readText, readURL, pickFile, toast, dialog, clone } from '../../shared/core.js';
import { sanitize } from '../../shared/md.js';

let site, api, curPage, selPart = null, selSec = null, device = 'desktop';
const LAYOUTS = { one: ['1'], two: ['1', '1'], three: ['1', '1', '1'], left: ['1', '2'], right: ['2', '1'], full: ['1'] };
const LAYOUT_NAMES = { one: 'Eine Spalte', two: 'Zwei Spalten', three: 'Drei Spalten', left: 'Drittel links', right: 'Drittel rechts', full: 'Volle Breite' };
const THEMES = { Hafen: { bg: '#ffffff', ink: '#14202b', accent: '#0b6e99', soft: '#eef6fa', font: 'system-ui' }, Wald: { bg: '#fbfbf7', ink: '#1d2a1f', accent: '#2f7a46', soft: '#eef5ec', font: 'Georgia, serif' }, Abend: { bg: '#12151c', ink: '#eef0f4', accent: '#ff9f43', soft: '#1c212b', font: 'system-ui' }, Papier: { bg: '#f6f1e7', ink: '#2a261f', accent: '#b4532a', soft: '#ede5d6', font: 'Georgia, serif' }, Klar: { bg: '#ffffff', ink: '#111111', accent: '#111111', soft: '#f2f2f2', font: 'system-ui' } };
const PART_TYPES = { text: 'Text', image: 'Bild', gallery: 'Bildergalerie', hero: 'Hero', links: 'Schnelllinks', video: 'Video', embed: 'Einbetten', button: 'Schaltfläche', quote: 'Zitat', stats: 'Kennzahlen', divider: 'Trenner', spacer: 'Abstand', contact: 'Kontakt' };
const PH = (w, h, label) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9ec5e8"/><stop offset="1" stop-color="#2f6f9f"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#g)"/><path d="M0 ${h * .72} Q${w * .3} ${h * .55} ${w * .55} ${h * .7} T${w} ${h * .62} V${h} H0Z" fill="#14445f" opacity=".55"/><text x="50%" y="46%" text-anchor="middle" font-family="system-ui" font-size="${Math.round(h / 9)}" fill="#fff" opacity=".9">${label}</text></svg>`);
const newPart = type => ({ id: uid(), type, ...({
  text: { html: '<h2>Überschrift</h2><p>Text hier eingeben. Markieren und Strg+B für fett.</p>' },
  image: { src: PH(1200, 700, 'Bild'), alt: '', caption: '', fit: 'cover' },
  gallery: { images: [PH(600, 400, '1'), PH(600, 400, '2'), PH(600, 400, '3')], layout: 'grid' },
  hero: { layout: 'tiles', items: [{ title: 'Willkommen', text: 'Kurzer Einstieg in das Thema', cta: 'Mehr erfahren', href: '#', img: PH(1200, 700, '') }] },
  links: { layout: 'grid', items: [{ title: 'Öffnungszeiten', href: '#' }, { title: 'Anfahrt', href: '#' }, { title: 'Kontakt', href: '#' }] },
  video: { url: '', caption: '' }, embed: { url: '', height: 420 },
  button: { label: 'Jetzt anfragen', href: '#', align: 'left' }, quote: { text: 'Ein Zitat, das hängen bleibt.', by: 'Name' },
  stats: { items: [{ n: '12', l: 'Jahre' }, { n: '480', l: 'Kunden' }, { n: '24 h', l: 'Antwortzeit' }] },
  divider: {}, spacer: { h: 40 }, contact: { name: 'Ihr Unternehmen', addr: 'Musterstraße 1, 12345 Musterstadt', mail: 'hallo@example.org', phone: '+49 30 1234567' },
}[type]) });
const page = () => site.pages.find(p => p.id === curPage) || site.pages[0];
const th = () => ({ ...THEMES[site.theme.name] || THEMES.Hafen, ...(site.theme.accent ? { accent: site.theme.accent } : {}) });
const safe = u => /^(https?:|mailto:|tel:|#|\.\/|[\w-]+\.html$)/i.test(String(u || '').trim()) ? String(u).trim() : '#';
// ---------- Rendern (gleiches HTML für Editor und Export) ----------
function videoEmbed(url) { const y = /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([\w-]{11})/.exec(url || ''); if (y) return `https://www.youtube-nocookie.com/embed/${y[1]}`; const v = /vimeo\.com\/(\d+)/.exec(url || ''); if (v) return `https://player.vimeo.com/video/${v[1]}`; return /^https:\/\/.+\.(mp4|webm)$/i.test(url || '') ? url : ''; }
function partHTML(p, edit) {
  const e = edit ? ` data-part="${p.id}"` : '';
  switch (p.type) {
    case 'text': return `<div class="w-text"${e}${edit ? ' contenteditable="true"' : ''}>${sanitize(p.html)}</div>`;
    case 'image': return `<figure class="w-img"${e}><img src="${esc(p.src)}" alt="${esc(p.alt)}" style="object-fit:${p.fit}">${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`;
    case 'gallery': return `<div class="w-gal ${p.layout}"${e}>${p.images.map(s => `<img src="${esc(s)}" alt="">`).join('')}</div>`;
    case 'hero': return `<div class="w-hero ${p.layout} n${p.items.length}"${e}>${p.items.slice(0, 5).map(it => `<a class="hi" href="${esc(safe(it.href))}" style="background-image:linear-gradient(transparent 30%,rgba(0,0,0,.65)),url('${esc(it.img)}')"><span><b>${esc(it.title)}</b>${it.text ? `<small>${esc(it.text)}</small>` : ''}${it.cta ? `<em>${esc(it.cta)} →</em>` : ''}</span></a>`).join('')}</div>`;
    case 'links': return `<div class="w-links ${p.layout}"${e}>${p.items.map(it => `<a href="${esc(safe(it.href))}"><i></i><span>${esc(it.title)}</span></a>`).join('')}</div>`;
    case 'video': { const src = videoEmbed(p.url); return `<figure class="w-video"${e}>${src ? (/\.(mp4|webm)$/i.test(src) ? `<video src="${esc(src)}" controls></video>` : `<iframe src="${esc(src)}" title="Video" allow="fullscreen" loading="lazy"></iframe>`) : '<div class="ph">Video-Link (YouTube, Vimeo oder MP4) im Seitenbereich eintragen</div>'}${p.caption ? `<figcaption>${esc(p.caption)}</figcaption>` : ''}</figure>`; }
    case 'embed': return `<div class="w-embed"${e}>${/^https:\/\//.test(p.url) ? `<iframe src="${esc(p.url)}" style="height:${+p.height || 420}px" loading="lazy" title="Eingebettet"></iframe>` : '<div class="ph">https-Adresse zum Einbetten eintragen</div>'}</div>`;
    case 'button': return `<div class="w-btn" style="text-align:${p.align}"${e}><a href="${esc(safe(p.href))}">${esc(p.label)}</a></div>`;
    case 'quote': return `<blockquote class="w-quote"${e}><p>${esc(p.text)}</p><cite>${esc(p.by)}</cite></blockquote>`;
    case 'stats': return `<div class="w-stats"${e}>${p.items.map(s => `<div><b>${esc(s.n)}</b><span>${esc(s.l)}</span></div>`).join('')}</div>`;
    case 'divider': return `<hr class="w-hr"${e}>`;
    case 'spacer': return `<div class="w-space" style="height:${+p.h || 40}px"${e}></div>`;
    case 'contact': return `<address class="w-contact"${e}><b>${esc(p.name)}</b><span>${esc(p.addr)}</span><a href="mailto:${esc(p.mail)}">${esc(p.mail)}</a><a href="tel:${esc(p.phone.replace(/\s/g, ''))}">${esc(p.phone)}</a></address>`;
  }
}
function pageHTML(pg, edit) {
  const t = th(); const nav = site.pages.filter(p => p.inNav !== false);
  const head = `<header class="s-head ${site.theme.header}"><a class="s-logo" href="${edit ? '#' : 'index.html'}">${esc(site.name)}</a><nav>${nav.map(p => `<a href="${edit ? '#' : fileOf(p)}" data-nav="${p.id}"${p.id === pg.id ? ' aria-current="page"' : ''}>${esc(p.title)}</a>`).join('')}</nav></header>`;
  const title = pg.titleArea?.show !== false ? `<section class="s-title ${pg.titleArea?.style || 'plain'}"${pg.titleArea?.img ? ` style="background-image:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.45)),url('${esc(pg.titleArea.img)}')"` : ''}><div class="s-in"><h1${edit ? ' data-title contenteditable="true"' : ''}>${esc(pg.title)}</h1>${pg.subtitle ? `<p>${esc(pg.subtitle)}</p>` : ''}${pg.titleArea?.author ? `<small>${esc(pg.titleArea.author)} · ${new Date(pg.updated || Date.now()).toLocaleDateString('de-DE')}</small>` : ''}</div></section>` : '';
  const secs = pg.sections.map(s => `<section class="s-sec l-${s.layout}${s.bg === 'soft' ? ' soft' : s.bg === 'accent' ? ' accent' : ''}"${edit ? ` data-sec="${s.id}"` : ''}><div class="s-in cols">${s.cols.map((col, ci) => `<div class="col"${edit ? ` data-col="${ci}"` : ''}>${col.map(p => partHTML(p, edit)).join('')}${edit ? `<button class="addp" data-addp="${s.id}:${ci}" title="Webpart hinzufügen">+</button>` : ''}</div>`).join('')}</div></section>`).join('');
  const foot = `<footer class="s-foot"><div class="s-in">${esc(site.footer || `© ${new Date().getFullYear()} ${site.name}`)}</div></footer>`;
  return { css: siteCSS(t), body: head + '<main>' + title + secs + '</main>' + foot };
}
const fileOf = p => p.id === site.pages[0].id ? 'index.html' : `${p.slug || p.id}.html`;
function siteCSS(t) { return `:root,.site{--bg:${t.bg};--ink:${t.ink};--ac:${t.accent};--soft:${t.soft}}*{box-sizing:border-box}body,.site{margin:0;background:var(--bg);color:var(--ink);font:17px/1.6 ${t.font};}img{max-width:100%;display:block}a{color:var(--ac)}
.s-in{max-width:1080px;margin:0 auto;padding:0 24px}.s-head{display:flex;align-items:center;gap:24px;padding:18px max(24px,calc(50% - 516px));border-bottom:1px solid color-mix(in srgb,var(--ink) 10%,transparent)}.s-head.center{flex-direction:column;gap:8px}.s-head.dark{background:var(--ink);color:var(--bg)}.s-head.dark a{color:var(--bg)}
.s-logo{font-weight:800;font-size:20px;color:inherit;text-decoration:none;margin-right:auto}.s-head.center .s-logo{margin:0}.s-head nav{display:flex;gap:18px;flex-wrap:wrap}.s-head nav a{color:inherit;text-decoration:none;opacity:.78}.s-head nav a[aria-current]{opacity:1;font-weight:650;box-shadow:inset 0 -2px var(--ac)}
.s-title{padding:72px 0 40px}.s-title h1{font-size:clamp(32px,5vw,54px);line-height:1.08;margin:0 0 12px;letter-spacing:-.01em}.s-title p{font-size:20px;opacity:.8;margin:0;max-width:60ch}.s-title small{display:block;margin-top:14px;opacity:.6}.s-title.color{background:var(--ac);color:#fff}.s-title.image{background-size:cover;background-position:center;color:#fff;padding:140px 0 80px}
.s-sec{padding:36px 0}.s-sec.soft{background:var(--soft)}.s-sec.accent{background:var(--ac);color:#fff}.s-sec.accent a{color:#fff}.cols{display:grid;gap:32px}.l-one .cols,.l-full .cols{grid-template-columns:1fr}.l-full .s-in{max-width:none;padding:0}.l-two .cols{grid-template-columns:1fr 1fr}.l-three .cols{grid-template-columns:repeat(3,1fr)}.l-left .cols{grid-template-columns:1fr 2fr}.l-right .cols{grid-template-columns:2fr 1fr}
.col>*+*{margin-top:22px}.w-text h2{font-size:30px;line-height:1.15;margin:0 0 10px}.w-text h3{font-size:22px;margin:0 0 8px}.w-text p{margin:0 0 12px}.w-img{margin:0}.w-img img{width:100%;border-radius:14px;aspect-ratio:16/9}figcaption{font-size:14px;opacity:.7;margin-top:6px}
.w-gal{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px}.w-gal img{border-radius:10px;aspect-ratio:3/2;object-fit:cover;width:100%}.w-gal.strip{display:flex;overflow-x:auto;scroll-snap-type:x mandatory}.w-gal.strip img{flex:0 0 70%;scroll-snap-align:start}
.w-hero{display:grid;gap:10px;grid-template-columns:repeat(var(--n,1),1fr)}.w-hero.n2{--n:2}.w-hero.n3,.w-hero.n4,.w-hero.n5{--n:3}.w-hero.tiles.n4 .hi:first-child,.w-hero.tiles.n5 .hi:first-child{grid-row:span 2}.w-hero.layers{grid-template-columns:1fr}.hi{display:flex;align-items:flex-end;min-height:260px;border-radius:16px;background-size:cover;background-position:center;color:#fff;text-decoration:none;padding:22px}.w-hero.n1 .hi{min-height:380px}.hi b{display:block;font-size:24px;line-height:1.15}.hi small{display:block;opacity:.9}.hi em{display:inline-block;margin-top:10px;font-style:normal;font-weight:600}
.w-links{display:grid;gap:10px}.w-links a{display:flex;align-items:center;gap:12px;text-decoration:none;color:inherit;padding:14px 16px;border-radius:12px;background:var(--soft)}.w-links i{width:28px;height:28px;border-radius:8px;background:var(--ac);flex:none}.w-links.grid{grid-template-columns:repeat(auto-fill,minmax(200px,1fr))}.w-links.compact{grid-template-columns:repeat(auto-fill,minmax(150px,1fr))}.w-links.compact a{padding:8px 10px}.w-links.compact i{width:16px;height:16px}.w-links.button{display:flex;flex-wrap:wrap}.w-links.button a{background:var(--ac);color:#fff}.w-links.button i{display:none}.w-links.list a{background:none;border-bottom:1px solid color-mix(in srgb,var(--ink) 12%,transparent);border-radius:0}.w-links.filmstrip{display:flex;overflow-x:auto}.w-links.filmstrip a{flex:0 0 220px;height:140px;flex-direction:column;justify-content:flex-end;align-items:flex-start}
.w-video,.w-embed{margin:0}.w-video iframe,.w-video video{width:100%;aspect-ratio:16/9;border:0;border-radius:14px}.w-embed iframe{width:100%;border:0;border-radius:12px}.ph{padding:40px;text-align:center;border:2px dashed color-mix(in srgb,var(--ink) 25%,transparent);border-radius:12px;opacity:.7}
.w-btn a{display:inline-block;background:var(--ac);color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:650}.s-sec.accent .w-btn a{background:#fff;color:var(--ac)}.w-quote{margin:0;padding:6px 0 6px 22px;border-left:4px solid var(--ac)}.w-quote p{font-size:24px;line-height:1.35;margin:0 0 8px}.w-quote cite{opacity:.7}
.w-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:16px}.w-stats b{display:block;font-size:42px;line-height:1;color:var(--ac)}.s-sec.accent .w-stats b{color:#fff}.w-hr{border:0;border-top:1px solid color-mix(in srgb,var(--ink) 15%,transparent)}.w-contact{font-style:normal;display:grid;gap:4px}
.s-foot{padding:36px 0;margin-top:40px;border-top:1px solid color-mix(in srgb,var(--ink) 10%,transparent);font-size:14px;opacity:.75}
@media(max-width:760px){.l-two .cols,.l-three .cols,.l-left .cols,.l-right .cols{grid-template-columns:1fr}.w-hero{grid-template-columns:1fr!important}.s-head{flex-wrap:wrap}}`; }
// ---------- Editor ----------
let shadow;
function mount(work, a) {
  api = a;
  work.innerHTML = `<div class="os-tools"><select class="inp" id="pagesel" aria-label="Seite" style="width:170px"></select><button class="tb" id="addpage" title="Neue Seite aus Vorlage">${ic('plus')} Seite</button>
    <span class="sep"></span><button class="tb" id="addsec" title="Abschnitt hinzufügen">${ic('layers')} Abschnitt</button><select class="inp" id="themesel" aria-label="Design" style="width:130px">${Object.keys(THEMES).map(k => `<option>${k}</option>`).join('')}</select>
    <span class="sep"></span><div class="seg">${[['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Mobil']].map(([d, l]) => `<button class="tb" data-dev="${d}">${l}</button>`).join('')}</div>
    <span class="sep"></span><span class="pill" id="pubstate"></span><button class="tb" id="publish" title="Veröffentlichen: als ZIP exportieren">${ic('up')} Veröffentlichen</button></div>
  <div class="os-main"><div class="canvas" id="sc"><div class="frame" id="frame"><div id="host"></div></div></div><aside class="side" id="pane" aria-label="Eigenschaften"></aside></div>`;
  shadow = $('#host').attachShadow({ mode: 'open' });
  $('#pagesel').onchange = e => { curPage = e.target.value; selPart = selSec = null; render(); };
  $('#addpage').onclick = addPage; $('#addsec').onclick = () => addSection();
  $('#themesel').onchange = e => { site.theme.name = e.target.value; site.theme.accent = ''; api.commit('Design'); render(); };
  $$('[data-dev]').forEach(b => b.onclick = () => { device = b.dataset.dev; render(); });
  $('#publish').onclick = () => publish();
  shadow.addEventListener('click', onClick, true);
  shadow.addEventListener('input', e => { const t = e.target.closest('[data-part]'); if (t) { const p = findPart(t.dataset.part); if (p?.type === 'text') { p.html = t.innerHTML; markDraft(); api.typing(); } } if (e.target.dataset?.title !== undefined) { page().title = e.target.textContent.trim(); markDraft(); api.typing(); } });
  shadow.addEventListener('focusout', e => { if (e.target.dataset?.title !== undefined) renderChrome(); });
}
function markDraft() { page().draft = true; page().updated = Date.now(); renderChrome(); }
function findPart(id) { for (const s of page().sections) for (const c of s.cols) for (const p of c) if (p.id === id) return p; }
function locate(id) { for (const s of page().sections) for (const c of s.cols) { const i = c.findIndex(p => p.id === id); if (i >= 0) return { s, c, i }; } }
function onClick(e) {
  const a = e.target.closest('a'); if (a && !e.target.closest('[contenteditable=true]')) { e.preventDefault(); const nav = a.dataset.nav; if (nav) { curPage = nav; selPart = selSec = null; render(); } }
  const add = e.target.closest('[data-addp]'); if (add) { const [sid, ci] = add.dataset.addp.split(':'); return pickPart(sid, +ci); }
  const p = e.target.closest('[data-part]'); const s = e.target.closest('[data-sec]');
  selPart = p?.dataset.part || null; selSec = s?.dataset.sec || null; highlight(); renderPane();
}
function highlight() { $$('.sel', shadow).forEach(x => x.classList.remove('sel')); if (selPart) shadow.querySelector(`[data-part="${selPart}"]`)?.classList.add('sel'); else if (selSec) shadow.querySelector(`[data-sec="${selSec}"]`)?.classList.add('sel'); }
const EDIT_CSS = `[data-part]{outline:1px dashed transparent;outline-offset:6px;border-radius:4px;cursor:pointer;transition:outline-color .15s}[data-part]:hover,[data-sec]:hover>.s-in{outline-color:rgba(0,120,255,.35)}[data-part].sel,[data-sec].sel{outline:2px solid #1677ff!important;outline-offset:6px}[data-sec]{position:relative}[data-sec]:hover::before{content:"Abschnitt";position:absolute;left:8px;top:6px;font:11px system-ui;color:#1677ff}
.addp{display:block;width:100%;margin-top:14px;height:34px;border:1.5px dashed rgba(0,120,255,.35);background:none;border-radius:10px;color:#1677ff;font-size:20px;cursor:pointer;opacity:0;transition:opacity .15s}.col:hover>.addp,.col:empty>.addp,.col:has(> .addp:only-child)>.addp{opacity:1}[contenteditable]:focus{outline:2px solid #1677ff;outline-offset:6px}`;
function render() { renderChrome(); const { css, body } = pageHTML(page(), true); shadow.innerHTML = `<style>${css}${EDIT_CSS}</style><div class="site">${body}</div>`; $('#frame').dataset.dev = device; highlight(); renderPane(); }
function renderChrome() { $('#pagesel').innerHTML = site.pages.map(p => `<option value="${p.id}"${p.id === page().id ? ' selected' : ''}>${esc(p.title)}${p.draft ? ' (Entwurf)' : ''}</option>`).join(''); $('#themesel').value = site.theme.name; $$('[data-dev]').forEach(b => b.classList.toggle('on', b.dataset.dev === device)); const drafts = site.pages.filter(p => p.draft).length; $('#pubstate').textContent = drafts ? `${drafts} Entwurf${drafts > 1 ? 'e' : ''}` : site.published ? 'Veröffentlicht ' + new Date(site.published).toLocaleDateString('de-DE') : 'Nicht veröffentlicht'; }
function renderPane() {
  const el = $('#pane'), pg = page();
  if (selPart) { const p = findPart(selPart); if (!p) { selPart = null; return renderPane(); } el.innerHTML = `<h3>${PART_TYPES[p.type]}</h3>${partFields(p)}<h3>Anordnen</h3><div class="g2"><button class="os-btn" data-pa="up">Nach oben</button><button class="os-btn" data-pa="down">Nach unten</button><button class="os-btn" data-pa="dup">Duplizieren</button><button class="os-btn" data-pa="copy">Kopieren</button><button class="os-btn" data-pa="del" style="color:var(--danger)">Löschen</button></div>`; bindPart(p); return; }
  if (selSec) { const s = pg.sections.find(x => x.id === selSec); el.innerHTML = `<h3>Abschnitt</h3><div class="lay">${Object.keys(LAYOUTS).map(k => `<button class="os-btn${s.layout === k ? ' on' : ''}" data-lay="${k}">${LAYOUT_NAMES[k]}</button>`).join('')}</div><div class="field"><label>Hintergrund</label><select id="sbg"><option value="">Keiner</option><option value="soft">Dezent</option><option value="accent">Akzentfarbe</option></select></div><h3>Anordnen</h3><div class="g2"><button class="os-btn" data-sa="up">Nach oben</button><button class="os-btn" data-sa="down">Nach unten</button><button class="os-btn" data-sa="dup">Duplizieren</button><button class="os-btn" data-sa="paste">Webpart einfügen</button><button class="os-btn" data-sa="del" style="color:var(--danger)">Löschen</button></div>`;
    $('#sbg').value = s.bg || ''; $('#sbg').onchange = e => { s.bg = e.target.value; api.commit('Hintergrund'); markDraft(); render(); };
    $$('[data-lay]', el).forEach(b => b.onclick = () => setLayout(s, b.dataset.lay)); $$('[data-sa]', el).forEach(b => b.onclick = () => secAction(s, b.dataset.sa)); return; }
  el.innerHTML = `<h3>Seite</h3><div class="field"><label>Titel</label><input id="ptitle" value="${esc(pg.title)}"></div><div class="field"><label>Untertitel</label><input id="psub" value="${esc(pg.subtitle || '')}"></div><div class="field"><label>Dateiname</label><input id="pslug" value="${esc(pg.slug || '')}" placeholder="${esc(fileOf(pg).replace('.html', ''))}"></div><div class="field"><label>Titelbereich</label><select id="pts"><option value="plain">Schlicht</option><option value="color">Farbfläche</option><option value="image">Bild</option><option value="hide">Ausblenden</option></select></div><div class="field"><label>Autor</label><input id="pauth" value="${esc(pg.titleArea?.author || '')}"></div><div class="field"><label>In Navigation</label><input type="checkbox" id="pnav" ${pg.inNav !== false ? 'checked' : ''}></div><div class="g2"><button class="os-btn" id="ptimg">Titelbild …</button><button class="os-btn" id="pdel" style="color:var(--danger)">Seite löschen</button></div>
    <h3>Website</h3><div class="field"><label>Name</label><input id="sname" value="${esc(site.name)}"></div><div class="field"><label>Akzent</label><input type="color" id="sacc" value="${th().accent}"></div><div class="field"><label>Kopfzeile</label><select id="shead"><option value="">Links</option><option value="center">Zentriert</option><option value="dark">Dunkel</option></select></div><div class="field"><label>Fußzeile</label><input id="sfoot" value="${esc(site.footer || '')}" placeholder="© Jahr Name"></div>
    <p class="mute" style="margin:10px 4px">Klick auf einen Bereich wählt ihn aus. Text direkt in der Seite bearbeiten. „+“ fügt Webparts ein. Veröffentlichen erstellt ein ZIP mit allen Seiten für jedes Webhosting.</p>`;
  $('#pts').value = pg.titleArea?.show === false ? 'hide' : pg.titleArea?.style || 'plain'; $('#shead').value = site.theme.header || '';
  const bind = (id, fn, ev = 'oninput') => $(id)[ev] = e => { fn(e.target.type === 'checkbox' ? e.target.checked : e.target.value); markDraft(); api.typing(); render(); };
  bind('#ptitle', v => pg.title = v, 'onchange'); bind('#psub', v => pg.subtitle = v, 'onchange'); bind('#pslug', v => pg.slug = v.replace(/[^\w-]/g, '-').toLowerCase(), 'onchange'); bind('#pauth', v => (pg.titleArea ||= {}).author = v, 'onchange');
  bind('#pts', v => { pg.titleArea ||= {}; pg.titleArea.show = v !== 'hide'; if (v !== 'hide') pg.titleArea.style = v; }, 'onchange'); bind('#pnav', v => pg.inNav = v, 'onchange');
  bind('#sname', v => site.name = v, 'onchange'); bind('#sacc', v => site.theme.accent = v, 'onchange'); bind('#shead', v => site.theme.header = v, 'onchange'); bind('#sfoot', v => site.footer = v, 'onchange');
  $('#ptimg').onclick = async () => { const f = await pickFile('image/*'); if (!f) return; (pg.titleArea ||= {}).img = await readURL(f); pg.titleArea.style = 'image'; api.commit('Titelbild'); markDraft(); render(); };
  $('#pdel').onclick = async () => { if (site.pages.length < 2) return toast('Die letzte Seite bleibt'); if (await dialog({ title: 'Seite löschen?', body: `<p>„${esc(pg.title)}“ wird entfernt. Rückgängig ist möglich.</p>`, actions: [{ label: 'Abbrechen', value: false }, { label: 'Löschen', pri: true, value: true }] })) { site.pages = site.pages.filter(p => p !== pg); curPage = site.pages[0].id; api.commit('Seite löschen'); render(); } };
}
function partFields(p) {
  const f = (k, l, v, t = 'text') => `<div class="field"><label>${l}</label><input data-k="${k}" type="${t}" value="${esc(v ?? '')}"></div>`;
  const lst = (title, items, keys) => `<h3>${title}</h3>${items.map((it, i) => `<div class="li">${keys.map(([k, l]) => `<input data-li="${i}" data-lk="${k}" placeholder="${l}" value="${esc(it[k] ?? '')}">`).join('')}<button class="tb" data-ldel="${i}" title="Entfernen">${ic('x')}</button></div>`).join('')}<button class="os-btn add" data-ladd="1">+ Eintrag</button>`;
  switch (p.type) {
    case 'text': return `<p class="mute" style="margin:0 4px 8px">Direkt in der Seite tippen. Formatieren:</p><div class="g2"><button class="os-btn" data-fmt="formatBlock:h2">Überschrift 2</button><button class="os-btn" data-fmt="formatBlock:h3">Überschrift 3</button><button class="os-btn" data-fmt="formatBlock:p">Absatz</button><button class="os-btn" data-fmt="bold">Fett</button><button class="os-btn" data-fmt="italic">Kursiv</button><button class="os-btn" data-fmt="insertUnorderedList">Liste</button><button class="os-btn" data-fmt="link">Link …</button><button class="os-btn" data-fmt="removeFormat">Format löschen</button></div>`;
    case 'image': return `<button class="os-btn add" data-img="src">Bild wählen …</button>${f('alt', 'Alt-Text', p.alt)}${f('caption', 'Beschriftung', p.caption)}<div class="field"><label>Anpassen</label><select data-k="fit"><option value="cover">Füllen</option><option value="contain">Einpassen</option></select></div>`;
    case 'gallery': return `<div class="field"><label>Layout</label><select data-k="layout"><option value="grid">Raster</option><option value="strip">Karussell</option></select></div><button class="os-btn add" data-gal="1">Bilder hinzufügen …</button><button class="os-btn add" data-galclr="1">Alle entfernen</button><p class="mute">${p.images.length} Bilder</p>`;
    case 'hero': return `<div class="field"><label>Layout</label><select data-k="layout"><option value="tiles">Kacheln</option><option value="layers">Ebenen</option></select></div>${lst('Elemente (max. 5)', p.items, [['title', 'Titel'], ['text', 'Text'], ['cta', 'Aufruf'], ['href', 'Link']])}<p class="mute">Bild je Element: Element anklicken und unten wählen.</p>${p.items.map((_, i) => `<button class="os-btn add" data-heroimg="${i}">Bild für Element ${i + 1} …</button>`).join('')}`;
    case 'links': return `<div class="field"><label>Layout</label><select data-k="layout"><option value="compact">Kompakt</option><option value="grid">Raster</option><option value="button">Schaltflächen</option><option value="list">Liste</option><option value="filmstrip">Filmstreifen</option></select></div>${lst('Links', p.items, [['title', 'Titel'], ['href', 'Adresse oder Seite.html']])}`;
    case 'video': return `${f('url', 'Adresse', p.url)}${f('caption', 'Beschriftung', p.caption)}<p class="mute">YouTube, Vimeo oder direkte MP4/WebM-Datei (https).</p>`;
    case 'embed': return `${f('url', 'https-Adresse', p.url)}${f('height', 'Höhe (px)', p.height, 'number')}<p class="mute">Zum Beispiel Karten, Formulare oder Kalender, die Einbettung erlauben.</p>`;
    case 'button': return `${f('label', 'Beschriftung', p.label)}${f('href', 'Link', p.href)}<div class="field"><label>Ausrichtung</label><select data-k="align"><option value="left">Links</option><option value="center">Mitte</option><option value="right">Rechts</option></select></div>`;
    case 'quote': return `${f('text', 'Zitat', p.text)}${f('by', 'Quelle', p.by)}`;
    case 'stats': return lst('Kennzahlen', p.items, [['n', 'Zahl'], ['l', 'Beschriftung']]);
    case 'spacer': return f('h', 'Höhe (px)', p.h, 'number');
    case 'contact': return `${f('name', 'Name', p.name)}${f('addr', 'Adresse', p.addr)}${f('mail', 'E-Mail', p.mail)}${f('phone', 'Telefon', p.phone)}`;
    default: return '<p class="mute">Keine Einstellungen.</p>';
  }
}
function bindPart(p) {
  const el = $('#pane'), done = () => { markDraft(); api.commit('Webpart'); render(); };
  $$('[data-k]', el).forEach(i => { if (i.tagName === 'SELECT') i.value = p[i.dataset.k] ?? i.value; i.onchange = () => { p[i.dataset.k] = i.type === 'number' ? +i.value : i.value; done(); }; });
  $$('[data-li]', el).forEach(i => i.onchange = () => { p.items[+i.dataset.li][i.dataset.lk] = i.value; done(); });
  $$('[data-ldel]', el).forEach(b => b.onclick = () => { p.items.splice(+b.dataset.ldel, 1); done(); });
  $('[data-ladd]', el)?.addEventListener('click', () => { if (p.type === 'hero' && p.items.length >= 5) return toast('Hero: höchstens 5 Elemente'); p.items.push(p.type === 'stats' ? { n: '0', l: 'Neu' } : p.type === 'hero' ? { title: 'Neues Element', text: '', cta: '', href: '#', img: PH(800, 600, '') } : { title: 'Neuer Link', href: '#' }); done(); });
  $('[data-img]', el)?.addEventListener('click', async () => { const f = await pickFile('image/*'); if (f) { p.src = await readURL(f); p.alt ||= f.name.replace(/\.[^.]+$/, ''); done(); } });
  $('[data-gal]', el)?.addEventListener('click', async () => { const fs = await pickFile('image/*', true); for (const f of fs || []) p.images.push(await readURL(f)); done(); });
  $('[data-galclr]', el)?.addEventListener('click', () => { p.images = []; done(); });
  $$('[data-heroimg]', el).forEach(b => b.onclick = async () => { const f = await pickFile('image/*'); if (f) { p.items[+b.dataset.heroimg].img = await readURL(f); done(); } });
  $$('[data-fmt]', el).forEach(b => b.onmousedown = async ev => { ev.preventDefault(); const t = shadow.querySelector(`[data-part="${p.id}"]`); t.focus(); const [cmd, val] = b.dataset.fmt.split(':'); if (cmd === 'link') { const u = await (await import('../../shared/core.js')).ask('Link', 'Adresse', 'https://'); if (u) document.execCommand('createLink', false, safe(u)); } else document.execCommand(cmd, false, val); p.html = t.innerHTML; markDraft(); api.commit('Text'); });
  $$('[data-pa]', el).forEach(b => b.onclick = () => { const L = locate(p.id); const act = b.dataset.pa; if (act === 'del') { L.c.splice(L.i, 1); selPart = null; } else if (act === 'up' && L.i > 0) L.c.splice(L.i - 1, 0, L.c.splice(L.i, 1)[0]); else if (act === 'down' && L.i < L.c.length - 1) L.c.splice(L.i + 1, 0, L.c.splice(L.i, 1)[0]); else if (act === 'dup') L.c.splice(L.i + 1, 0, { ...clone(p), id: uid() }); else if (act === 'copy') { site.__clip = clone(p); toast('Webpart kopiert. Im Abschnitt „Webpart einfügen“.'); return; } done(); });
}
async function pickPart(sid, ci) {
  pendingAdd = [sid, ci];
  const v = await dialog({ title: 'Webpart hinzufügen', body: `<div class="pgrid">${Object.entries(PART_TYPES).map(([k, l]) => `<button class="os-btn" data-pt="${k}">${l}</button>`).join('')}</div>`, actions: [{ label: 'Abbrechen', value: null }] }); void v;
}
document.addEventListener('click', e => { const b = e.target.closest?.('[data-pt]'); if (!b || !pendingAdd) return; const [sid, ci] = pendingAdd; const s = page().sections.find(x => x.id === sid); const p = newPart(b.dataset.pt); s.cols[ci].push(p); selPart = p.id; $('.os-dlg')?.remove(); api.commit('Webpart'); markDraft(); render(); });
let pendingAdd = null;
function setLayout(s, lay) { const n = LAYOUTS[lay].length; const all = s.cols.flat(); const cols = Array.from({ length: n }, () => []); s.cols.forEach((c, i) => cols[Math.min(i, n - 1)].push(...c)); if (!all.length) cols.forEach(() => {}); s.cols = cols; s.layout = lay; api.commit('Layout'); markDraft(); render(); }
function secAction(s, act) { const a = page().sections, i = a.indexOf(s); if (act === 'del') { a.splice(i, 1); selSec = null; } else if (act === 'up' && i > 0) a.splice(i - 1, 0, a.splice(i, 1)[0]); else if (act === 'down' && i < a.length - 1) a.splice(i + 1, 0, a.splice(i, 1)[0]); else if (act === 'dup') { const c = clone(s); c.id = uid(); c.cols.forEach(col => col.forEach(p => p.id = uid())); a.splice(i + 1, 0, c); } else if (act === 'paste') { if (!site.__clip) return toast('Zuerst einen Webpart kopieren'); s.cols[0].push({ ...clone(site.__clip), id: uid() }); } api.commit('Abschnitt'); markDraft(); render(); }
function addSection(layout = 'one', parts = [[newPart('text')]]) { const s = { id: uid(), layout, bg: '', cols: LAYOUTS[layout].map((_, i) => parts[i] || []) }; page().sections.push(s); selSec = s.id; selPart = null; api.commit('Abschnitt'); markDraft(); render(); }
const TEMPLATES = {
  'Leer': () => [],
  'Thema': () => [{ id: uid(), layout: 'full', bg: '', cols: [[newPart('hero')]] }, { id: uid(), layout: 'two', bg: '', cols: [[newPart('text')], [newPart('image')]] }, { id: uid(), layout: 'one', bg: 'soft', cols: [[newPart('links')]] }],
  'Nachrichtenbeitrag': () => [{ id: uid(), layout: 'right', bg: '', cols: [[{ ...newPart('text'), html: '<p><b>Kurzfassung:</b> Worum es geht, in zwei Sätzen.</p><p>Text des Beitrags …</p>' }, newPart('image')], [newPart('quote'), newPart('contact')]] }],
  'Team': () => [{ id: uid(), layout: 'three', bg: '', cols: ['Lea', 'Tim', 'Aylin'].map(n => [{ ...newPart('image'), src: PH(600, 600, n), alt: n }, { ...newPart('text'), html: `<h3>${n}</h3><p>Rolle und kurze Vorstellung.</p>` }]) }],
};
async function addPage() {
  const v = await dialog({ title: 'Neue Seite', body: `<div class="field"><label>Titel</label><input id="np" value="Neue Seite"></div><div class="field"><label>Vorlage</label><select id="nt">${Object.keys(TEMPLATES).map(k => `<option>${k}</option>`).join('')}</select></div>`, actions: [{ label: 'Abbrechen', value: null }, { label: 'Erstellen', pri: true, value: d => [$('#np', d).value, $('#nt', d).value] }] });
  if (!v) return; const pg = { id: uid(), title: v[0] || 'Seite', subtitle: '', sections: TEMPLATES[v[1]](), draft: true, updated: Date.now() }; site.pages.push(pg); curPage = pg.id; selPart = selSec = null; api.commit('Seite'); render();
}
function exportFiles() { const files = site.pages.map(pg => { const { css, body } = pageHTML(pg, false); return { name: fileOf(pg), data: `<!DOCTYPE html>\n<html lang="de">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>${esc(pg.title)} · ${esc(site.name)}</title>\n${pg.seoDesc ? `<meta name="description" content="${esc(pg.seoDesc)}">\n` : ''}<meta name="generator" content="OpenSites">\n<link rel="stylesheet" href="style.css">\n</head>\n<body>\n${body}\n</body>\n</html>\n`, css }; }); return [...files.map(({ name, data }) => ({ name, data })), { name: 'style.css', data: files[0].css }]; }
async function publish() { site.pages.forEach(p => p.draft = false); site.published = Date.now(); api.commit('Veröffentlichen'); render(); await api.download(`${(site.name || 'website').replace(/[^\w-]+/g, '-')}.zip`, zip(exportFiles()), 'application/zip'); toast('Alle Seiten veröffentlicht und als ZIP exportiert'); }
const SAMPLE = () => { const p1 = uid(), p2 = uid(); return { name: 'Café am Hafen', theme: { name: 'Hafen', header: '', accent: '' }, footer: '© 2026 Café am Hafen · Kaistraße 4 · Kiel', pages: [
  { id: p1, title: 'Willkommen am Wasser', subtitle: 'Frühstück, Kuchen und Kaffee mit Blick auf die Förde. Täglich ab 8 Uhr.', titleArea: { style: 'color' }, updated: Date.now(), sections: [
    { id: uid(), layout: 'full', bg: '', cols: [[{ id: uid(), type: 'hero', layout: 'tiles', items: [{ title: 'Frühstück bis 14 Uhr', text: 'Mit Brötchen vom Bäcker nebenan', cta: 'Zur Karte', href: 'karte.html', img: PH(1200, 800, '') }, { title: 'Kuchen des Tages', text: 'Heute: Rhabarber mit Baiser', cta: '', href: '#', img: PH(800, 600, '') }, { title: 'Terrasse', text: '40 Plätze am Kai', cta: '', href: '#', img: PH(800, 600, '') }] }]] },
    { id: uid(), layout: 'two', bg: '', cols: [[{ id: uid(), type: 'text', html: '<h2>Seit 2014 am Hafen</h2><p>Wir rösten unseren Kaffee selbst und backen jeden Morgen frisch. Hunde sind willkommen, Kinder bekommen Kakao mit Sahne.</p>' }, { id: uid(), type: 'button', label: 'Tisch reservieren', href: 'mailto:hallo@example.org', align: 'left' }], [{ id: uid(), type: 'stats', items: [{ n: '12', l: 'Jahre' }, { n: '40', l: 'Plätze draußen' }, { n: '7', l: 'Tage geöffnet' }] }]] },
    { id: uid(), layout: 'one', bg: 'soft', cols: [[{ id: uid(), type: 'links', layout: 'grid', items: [{ title: 'Speisekarte', href: 'karte.html' }, { title: 'Öffnungszeiten', href: '#' }, { title: 'Anfahrt', href: '#' }, { title: 'Gutscheine', href: '#' }] }]] },
    { id: uid(), layout: 'left', bg: '', cols: [[{ id: uid(), type: 'contact', name: 'Café am Hafen', addr: 'Kaistraße 4, 24103 Kiel', mail: 'hallo@example.org', phone: '+49 431 000000' }], [{ id: uid(), type: 'quote', text: 'Der beste Platz, um Schiffe zu zählen.', by: 'Gästebuch, Juli 2026' }]] }] },
  { id: p2, slug: 'karte', title: 'Speisekarte', subtitle: 'Alles hausgemacht. Allergene auf Nachfrage.', titleArea: { style: 'plain' }, updated: Date.now(), sections: [
    { id: uid(), layout: 'two', bg: '', cols: [[{ id: uid(), type: 'text', html: '<h2>Frühstück</h2><ul><li>Hafenfrühstück · 12,50 €</li><li>Porridge mit Beeren · 7,90 €</li><li>Rührei mit Krabben · 11,90 €</li></ul>' }], [{ id: uid(), type: 'text', html: '<h2>Kaffee</h2><ul><li>Espresso · 2,40 €</li><li>Cappuccino · 3,60 €</li><li>Filterkaffee · 3,20 €</li></ul>' }]] }] }] }; };

// ---------- Menüband ----------
const curSec = () => page().sections.find(x => x.id === selSec) || (selPart ? locate(selPart)?.s : null) || page().sections.at(-1);
function addPartTo(type) { let s = curSec(); if (!s) { addSection('one', [[]]); s = page().sections.at(-1); } const p = newPart(type); (s.cols[0] || (s.cols[0] = [])).push(p); selPart = p.id; api.commit('Webpart'); markDraft(); render(); }
function secDo(act) { const s = curSec(); if (!s) return toast('Zuerst einen Abschnitt anklicken'); secAction(s, act); }
function secLayout(l) { const s = curSec(); if (!s) return toast('Zuerst einen Abschnitt anklicken'); setLayout(s, l); }
function secBg(v) { const s = curSec(); if (!s) return toast('Zuerst einen Abschnitt anklicken'); s.bg = v; api.commit('Hintergrund'); markDraft(); render(); }
function partDo(act) { const p = selPart && locate(selPart); if (!p) return toast('Zuerst einen Webpart anklicken'); const { c, i } = p; if (act === 'up' && i > 0) c.splice(i - 1, 0, c.splice(i, 1)[0]); else if (act === 'down' && i < c.length - 1) c.splice(i + 1, 0, c.splice(i, 1)[0]); else if (act === 'dup') { const n = { ...clone(c[i]), id: uid() }; c.splice(i + 1, 0, n); selPart = n.id; } else if (act === 'del') { c.splice(i, 1); selPart = null; } else if (act === 'copy') { site.__clip = clone(c[i]); toast('Webpart kopiert'); return; } else return; api.commit('Webpart'); markDraft(); render(); }
function pageDo(act) { const pg = page(), a = site.pages, i = a.indexOf(pg); if (act === 'up' && i > 0) a.splice(i - 1, 0, a.splice(i, 1)[0]); else if (act === 'down' && i < a.length - 1) a.splice(i + 1, 0, a.splice(i, 1)[0]); else if (act === 'dup') { const c = clone(pg); c.id = uid(); c.title += ' (Kopie)'; c.slug = ''; c.sections.forEach(s => { s.id = uid(); s.cols.forEach(col => col.forEach(p => p.id = uid())); }); a.splice(i + 1, 0, c); curPage = c.id; } else if (act === 'del') { if (a.length < 2) return toast('Die letzte Seite bleibt'); a.splice(i, 1); curPage = a[Math.max(0, i - 1)].id; } else if (act === 'nav') pg.inNav = pg.inNav === false ? true : false; else return; api.commit('Seite'); render(); }
async function askPage(k, title, label, site_ = false) { const o = site_ ? site : page(); const v = await ask(title, label, o[k] || ''); if (v != null) { o[k] = v; api.commit(title); markDraft(); render(); } }
function seoCheck() { const out = []; site.pages.forEach(pg => { if (!pg.title || pg.title.length < 3) out.push(`${pg.title || '(ohne Titel)'}: Titel zu kurz`); if (pg.title && pg.title.length > 60) out.push(`${pg.title}: Titel länger als 60 Zeichen`); if (!pg.seoDesc) out.push(`${pg.title}: Meta-Beschreibung fehlt`); else if (pg.seoDesc.length > 160) out.push(`${pg.title}: Beschreibung länger als 160 Zeichen`); const h1 = (pg.sections.flatMap(s => s.cols.flat()).filter(p => p.type === 'text').map(p => (p.html.match(/<h1/g) || []).length).reduce((a, b) => a + b, 0)); if (h1 > 1) out.push(`${pg.title}: mehrere H1-Überschriften`); pg.sections.forEach(s => s.cols.flat().forEach(p => { if (p.type === 'image' && !p.alt) out.push(`${pg.title}: Bild ohne Alternativtext`); if (p.type === 'gallery') out.push(`${pg.title}: Galeriebilder bitte mit Alt-Text im Quelltext prüfen`); })); }); dialog({ title: 'SEO und Zugänglichkeit', body: out.length ? `<ul>${out.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '<p>Keine Auffälligkeiten.</p>' }); }
function contrastCheck() { const t = th(); const L = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; }; const cr = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }; const rows = [['Text auf Hintergrund', cr(t.ink, t.bg)], ['Weiß auf Akzent (Schaltflächen)', cr('#ffffff', t.accent)], ['Akzent auf Hintergrund (Links)', cr(t.accent, t.bg)]]; dialog({ title: 'Kontrastprüfung', body: `<table style="width:100%">${rows.map(([n, v]) => `<tr><td style="padding:4px 0">${n}</td><td style="text-align:right">${v.toFixed(1)}:1 ${v >= 4.5 ? '✓ AA' : v >= 3 ? '(nur große Schrift)' : '✗ zu niedrig'}</td></tr>`).join('')}</table>` }); }
function outline() { const out = []; page().sections.forEach(s => s.cols.flat().forEach(p => { if (p.type === 'text') [...p.html.matchAll(/<(h[1-3])[^>]*>(.*?)<\/\1>/g)].forEach(m => out.push(`${'  '.repeat(+m[1][1] - 1)}${m[1].toUpperCase()}: ${m[2].replace(/<[^>]+>/g, '')}`)); })); dialog({ title: 'Überschriftenstruktur', body: `<pre style="white-space:pre-wrap;font:12px var(--mono)">${esc(out.join('\n') || 'Keine Überschriften im Text')}</pre>` }); }
async function sitemap() { const base = await ask('Sitemap', 'Adresse der Website (https://…)', 'https://example.org/'); if (!base) return; const b = base.replace(/\/?$/, '/'); const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${site.pages.map(p => `  <url><loc>${b}${fileOf(p) === 'index.html' ? '' : fileOf(p)}</loc></url>`).join('\n')}\n</urlset>\n`; (await import('../../shared/core.js')).download('sitemap.xml', xml, 'application/xml'); }
async function robots() { (await import('../../shared/core.js')).download('robots.txt', 'User-agent: *\nAllow: /\n', 'text/plain'); }
function viewSource() { const { css, body } = pageHTML(page(), false); dialog({ title: 'Quelltext der Seite', body: `<textarea class="inp" readonly rows="16" style="height:auto;font:11px var(--mono)">${esc(body)}</textarea>` }); }
function openPreview() { const { css, body } = pageHTML(page(), false); const w = window.open('', '_blank'); if (w) { w.document.write(`<!doctype html><meta charset="utf-8"><style>${css}</style>${body}`); w.document.close(); } else toast('Fenster wurde blockiert'); }
let zoomS = 1; const setZoomS = z => { zoomS = z; $('#frame').style.zoom = z; };
const SPACING = { eng: .8, normal: 1, weit: 1.25 };
const sitesRibbon = (api2, G, pick) => {
  const ps = pick('#pagesel');
  return [
  { id: 'Start', groups: [
    { label: 'Seite', items: [...ps, B('plus', 'Neue Seite', addPage), B('copy', 'Duplizieren', () => pageDo('dup'), { s: 1 }), B('trash', 'Löschen', () => pageDo('del'), { s: 1 })] },
    { label: 'Abschnitt', items: [B('layers', 'Abschnitt', () => addSection()), M('page', 'Layout', Object.entries(LAYOUT_NAMES).map(([k, l]) => ({ label: l, run: () => secLayout(k) }))), S('Hintergrund', [['', 'Kein Hintergrund'], ['soft', 'Dezent'], ['accent', 'Akzentfarbe']], () => curSec()?.bg || '', secBg, { w: 124 })] },
    { label: 'Anordnen', rows: 3, items: [B('up', 'Abschnitt nach oben', () => secDo('up'), { s: 1 }), B('down', 'Abschnitt nach unten', () => secDo('down'), { s: 1 }), B('copy', 'Abschnitt duplizieren', () => secDo('dup'), { s: 1 }), B('trash', 'Abschnitt löschen', () => secDo('del'), { s: 1 }), B('up', 'Webpart nach oben', () => partDo('up'), { s: 1 }), B('down', 'Webpart nach unten', () => partDo('down'), { s: 1 })] },
    { label: 'Webpart', rows: 3, items: [B('copy', 'Kopieren', () => partDo('copy'), { s: 1 }), B('copy', 'Duplizieren', () => partDo('dup'), { s: 1 }), B('trash', 'Löschen', () => partDo('del'), { s: 1 }), B('plus', 'Einfügen', () => secDo('paste'), { s: 1 })] },
  ] },
  { id: 'Einfügen', groups: [
    { label: 'Text und Medien', items: [['text', 'Text', 'text'], ['image', 'Bild', 'image'], ['gallery', 'Galerie', 'grid'], ['video', 'Video', 'play'], ['embed', 'Einbetten', 'code']].map(([t, l, i]) => B(i, l, () => addPartTo(t))) },
    { label: 'Navigation', items: [['hero', 'Hero', 'star'], ['links', 'Schnelllinks', 'link'], ['button', 'Schaltfläche', 'rect']].map(([t, l, i]) => B(i, l, () => addPartTo(t))) },
    { label: 'Inhalt', items: [['quote', 'Zitat', 'quote'], ['stats', 'Kennzahlen', 'chart'], ['contact', 'Kontakt', 'comment'], ['divider', 'Trenner', 'hr'], ['spacer', 'Abstand', 'ruler']].map(([t, l, i]) => B(i, l, () => addPartTo(t))) },
    { label: 'Abschnittsvorlagen', items: [M('layers', 'Abschnitt mit …', [['Hero und Text', () => addSection('full', [[newPart('hero')]])], ['Text + Bild', () => addSection('two', [[newPart('text')], [newPart('image')]])], ['Drei Kennzahlen', () => addSection('one', [[newPart('stats')]])], ['Zitat', () => addSection('one', [[newPart('quote')]])], ['Galerie', () => addSection('one', [[newPart('gallery')]])], ['Kontakt', () => addSection('two', [[newPart('text')], [newPart('contact')]])], ['Drei Spalten Text', () => addSection('three', [[newPart('text')], [newPart('text')], [newPart('text')]])]].map(([l, f]) => ({ label: l, run: f })))] },
  ] },
  { id: 'Design', groups: [
    { label: 'Designs', items: [S('Design', Object.keys(THEMES).map(k => [k, k]), () => site.theme.name, v => { site.theme.name = v; site.theme.accent = ''; api.commit('Design'); render(); }, { w: 110 })] },
    { label: 'Farben', items: [CL('Akzentfarbe', () => th().accent, v => { site.theme.accent = v; api.commit('Akzent'); render(); }), B('eraser', 'Akzent zurücksetzen', () => { site.theme.accent = ''; api.commit('Akzent'); render(); })] },
    { label: 'Kopf- und Fußzeile', items: [S('Kopfzeile', [['', 'Links'], ['center', 'Zentriert'], ['dark', 'Dunkel']], () => site.theme.header || '', v => { site.theme.header = v; api.commit('Kopfzeile'); render(); }, { w: 104 }), B('text', 'Fußzeile', () => askPage('footer', 'Fußzeile', '© Jahr Name', true)), B('text', 'Website-Name', () => askPage('name', 'Website-Name', 'Name', true))] },
    { label: 'Seitentitel', items: [S('Titelbereich', [['plain', 'Einfach'], ['image', 'Mit Bild'], ['hide', 'Ausblenden']], () => page().titleArea?.show === false ? 'hide' : page().titleArea?.style || 'plain', v => { const pg = page(); pg.titleArea ||= {}; pg.titleArea.show = v !== 'hide'; if (v !== 'hide') pg.titleArea.style = v; api.commit('Titelbereich'); markDraft(); render(); }, { w: 110 }), B('image', 'Titelbild', () => $('#ptimg')?.click())] },
  ] },
  { id: 'Seiten', groups: [
    { label: 'Reihenfolge', rows: 3, items: [B('up', 'Seite nach oben', () => pageDo('up'), { s: 1 }), B('down', 'Seite nach unten', () => pageDo('down'), { s: 1 }), B('list', 'In Navigation', () => pageDo('nav'), { s: 1, on: () => page().inNav !== false })] },
    { label: 'Seiteneinstellungen', items: [B('text', 'Titel', () => askPage('title', 'Seitentitel', 'Titel')), B('text', 'Untertitel', () => askPage('subtitle', 'Untertitel', 'Untertitel')), B('link', 'Dateiname', async () => { const v = await ask('Dateiname', 'Name ohne .html', page().slug || ''); if (v != null) { page().slug = v.replace(/[^\w-]/g, '-').toLowerCase(); api.commit('Dateiname'); markDraft(); render(); } })] },
  ] },
  { id: 'SEO', groups: [
    { label: 'Suchmaschinen', items: [B('text', 'Meta-Beschreibung', () => askPage('seoDesc', 'Meta-Beschreibung', 'Beschreibung (bis 160 Zeichen)')), B('check', 'SEO-Prüfung', seoCheck), B('list', 'Überschriften', outline)] },
    { label: 'Zugänglichkeit', items: [B('eye', 'Kontrastprüfung', contrastCheck)] },
    { label: 'Dateien', items: [B('list', 'Sitemap', sitemap), B('text', 'robots.txt', robots)] },
  ] },
  { id: 'Ansicht', groups: [
    { label: 'Gerät', items: [['desktop', 'Desktop'], ['tablet', 'Tablet'], ['mobile', 'Mobil']].map(([d, l]) => B('page', l, () => { device = d; render(); }, { on: () => device === d })) },
    { label: 'Zoom', items: [B('zoomin', 'Zoomen', () => setZoomS(Math.min(1.5, zoomS + .1))), B('zoomout', 'Verkleinern', () => setZoomS(Math.max(.5, zoomS - .1))), B('search', '100 %', () => setZoomS(1))] },
    { label: 'Anzeigen', items: [B('code', 'Quelltext', viewSource), B('eye', 'Vorschau im Fenster', openPreview), B('list', 'Eigenschaften', () => $('#pane').classList.toggle('hide'), { on: () => !$('#pane')?.classList.contains('hide') })] },
  ] },
  { id: 'Veröffentlichen', groups: [
    { label: 'Exportieren', items: [B('up', 'Als ZIP', () => publish()), B('code', 'Einzelne HTML', () => window.__openApp.exportAs('html')), B('table', 'Projekt (JSON)', () => window.__openApp.exportAs('json'))] },
    { label: 'Status', items: [B('check', 'Alle als veröffentlicht', () => { site.pages.forEach(p => p.draft = false); api.commit('Status'); render(); })] },
  ] },
  ];
};

createApp({
  id: 'opensites', ribbon: sitesRibbon, name: 'OpenSites', icon: '../../shared/icons/OpenSites.svg', accent: '#2f7de1', sampleName: 'Café am Hafen',
  tagline: 'Websites aus Abschnitten und Bausteinen gestalten und als fertige Dateien veröffentlichen.',
  keys: [['Text fett / kursiv', 'Strg+B / Strg+I'], ['Bereich wählen', 'Klick'], ['Webpart einfügen', '„+“ in einer Spalte']],
  empty: () => ({ name: 'Meine Website', theme: { name: 'Hafen', header: '', accent: '' }, footer: '', pages: [{ id: uid(), title: 'Startseite', subtitle: '', titleArea: { style: 'plain' }, sections: [{ id: uid(), layout: 'one', bg: '', cols: [[newPart('text')]] }], draft: true }] }),
  sample: SAMPLE, mount, nativeUndo: true,
  load(d) { site = d; if (!site.pages.some(p => p.id === curPage)) curPage = site.pages[0].id; const S = page().sections, sc = S.find(x => x.id === selSec); if (!sc || (selPart && !JSON.stringify(sc).includes(`"${selPart}"`))) { if (!sc) selSec = null; selPart = null; } render(); }, get: () => { const { __clip, ...rest } = site; void __clip; return rest; },
  imports: [
    { label: 'OpenSites-Datei (.json)', accept: '.json', run: async f => { const d = JSON.parse(await readText(f)); if (!Array.isArray(d.pages)) throw new Error('Keine OpenSites-Datei'); return d; } },
    { label: 'Text oder Markdown als neue Seite (.md, .txt)', accept: '.md,.txt', run: async (f, cur) => { const { mdToHtml } = await import('../../shared/md.js'); const t = await readText(f); const pg = { id: uid(), title: (/^#\s+(.+)/m.exec(t) || [, f.name.replace(/\.[^.]+$/, '')])[1], subtitle: '', sections: [{ id: uid(), layout: 'one', bg: '', cols: [[{ id: uid(), type: 'text', html: mdToHtml(t.replace(/^#\s+.+\n/, '')) }]] }], draft: true }; if (cur) { cur.pages.push(pg); curPage = pg.id; return { __merge: true, doc: cur }; } return { name: pg.title, theme: { name: 'Hafen' }, pages: [pg] }; } },
  ],
  exports: [
    { label: 'Website als ZIP (alle Seiten)', ext: 'zip', mime: 'application/zip', run: () => zip(exportFiles()) },
    { label: 'Aktuelle Seite als eine HTML-Datei', ext: 'html', mime: 'text/html', run: () => { const { css, body } = pageHTML(page(), false); return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(page().title)}</title><style>${css}</style></head><body>${body}</body></html>`; } },
    { label: 'OpenSites-Datei (.json)', ext: 'json', mime: 'application/json', run: d => JSON.stringify(d) },
  ],
});
