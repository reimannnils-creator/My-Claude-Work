// Screenshot-/Szenen-Werkzeug für HTML Dungeons (Entwicklung, nicht Teil des Spiels).
// Aufruf: node htmldungeons/tools/shot.cjs [--html=pfad] [--out=bild.png] [--w=960] [--h=540] [--q=1] [--cut] [--wait=1500] [--steps="..."]
// Schritte (getrennt durch ';;'):  hub | level:c1l1 | rift:3 | title | wait:ms | frames:n | shot:datei.png | key:KeyE | js:<Ausdruck>
//   (oder --stepsfile=datei, ein Schritt je Zeile)
//   'frames:n' wartet n gerenderte Bilder (Software-GPU ist langsam!). Ohne --cut werden Zwischensequenzen übersprungen (G.noCutscenes).
//   js: Ausdruck läuft im Seitenkontext mit g = window.__game, G = g.G (z. B. js:G.player.x+=3).
// Gibt Konsolenfehler, Seitenfehler und Render-Statistik aus. Exit 1 bei Fehlern.
// Mehrere Agenten teilen sich 4 CPU-Kerne: Aufruf am besten mit  flock /tmp/hd-chromium.lock node ...
const path = require('path');
let chromium; try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node22/lib/node_modules/playwright')); }
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith('--' + k + '=')); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => process.argv.includes('--' + k);
(async () => {
  const file = path.resolve(arg('html', path.join(__dirname, '..', 'htmldungeons.html')));
  const out = arg('out', 'shot.png'), W = +arg('w', 960), H = +arg('h', 540), Q = +arg('q', 1);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errs = [];
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push('[' + m.type() + '] ' + m.text()); });
  page.on('pageerror', (e) => errs.push('[pageerror] ' + e.message + ' ' + (e.stack || '').split('\n').slice(1, 3).join(' ')));
  await page.goto('file://' + file);
  await page.waitForFunction(() => window.__game && window.__game.G && window.__game.G.R, null, { timeout: 30000 });
  await page.evaluate(([q, cut]) => { const G = window.__game.G; G.R.setQuality(q); if (G.settings) G.settings.quality = q; if (!cut) G.noCutscenes = true; }, [Q, flag('cut')]);
  const frames = async (n) => { const f0 = await page.evaluate(() => window.__game.GAME.frames + window.__game.GAME.fpsT * 0 + (window.__game.__fc || 0)); await page.evaluate((n) => new Promise((res) => { let k = 0; const tick = () => { if (++k >= n) res(); else requestAnimationFrame(tick); }; requestAnimationFrame(tick); }), n); };
  const settle = async () => { await page.evaluate(() => { const G = window.__game.G; if (G.camCtl) G.camCtl.blend = 0; }); await frames(3); };
  // --stepsfile=datei: ein Schritt je Zeile (praktisch für lange js:-Ausdrücke); sonst --steps="a;;b"
  const sf = arg('stepsfile', ''); const stepSrc = sf ? require('fs').readFileSync(sf, 'utf8').split('\n') : (arg('steps', 'hub') || '').split(';;');
  const steps = stepSrc.map((s) => s.trim()).filter(Boolean);
  let shots = 0;
  for (const st of steps) {
    try {
      if (st === 'hub') { await page.evaluate(() => { const g = window.__game; g.GAME.newGame('liora'); }); await page.waitForFunction(() => window.__game.G.mode === 'hub' && window.__game.G.player, null, { timeout: 60000 }); await page.waitForTimeout(800); await settle(); }
      else if (st === 'title') { await page.waitForTimeout(500); await frames(4); }
      else if (st.startsWith('level:') || st.startsWith('rift:')) {
        const id = st.slice(st.indexOf(':') + 1), rift = st.startsWith('rift:');
        await page.evaluate(([id, rift]) => { const g = window.__game; if (!g.G.profile) { g.GAME.newGame('liora'); } }, [id, rift]);
        await page.waitForFunction(() => window.__game.G.profile, null, { timeout: 60000 });
        await page.evaluate(([id, rift]) => { const g = window.__game; g.UI.closeAll(); window.__lvDone = false; g.GAME.startLevel(rift ? g.riftSpec(+id) : g.LEVEL_BY_ID[id], 2).then(() => { window.__lvDone = true; }); }, [id, rift]);
        await page.waitForFunction(() => window.__lvDone && window.__game.G.mode === 'level' && !window.__game.CUTSCENE.isPlaying(), null, { timeout: 180000 });
        await page.waitForTimeout(500); await settle();
      }
      else if (st.startsWith('wait:')) await page.waitForTimeout(+st.slice(5));
      else if (st.startsWith('frames:')) await frames(+st.slice(7));
      else if (st.startsWith('key:')) { await page.keyboard.down(st.slice(4)); await frames(2); await page.keyboard.up(st.slice(4)); }
      else if (st.startsWith('shot:')) { await frames(2); await page.screenshot({ path: st.slice(5), timeout: 150000 }); shots++; }
      else if (st.startsWith('js:')) { const r = await page.evaluate((src) => { const g = window.__game, G = g.G; const v = (0, eval)('(function(g,G){return (' + src + ');})')(g, G); return v && v.then ? v.then((x) => JSON.stringify(x)) : JSON.stringify(v); }, st.slice(3)); if (r !== undefined) console.log('js>', String(r).slice(0, 2000)); }
      else console.log('Unbekannter Schritt:', st);
    } catch (e) { errs.push('[schritt ' + st + '] ' + e.message.split('\n')[0]); }
  }
  await page.waitForTimeout(+arg('wait', 600));
  if (!shots) { await frames(2); await page.screenshot({ path: out, timeout: 150000 }); }
  const stats = await page.evaluate(() => { const G = window.__game.G; return G.R ? G.R.stats : null; });
  console.log('stats', JSON.stringify(stats));
  const uniq = Array.from(new Set(errs));
  console.log(uniq.length ? 'FEHLER/WARNUNGEN:\n' + uniq.slice(0, 30).join('\n') : 'keine Fehler');
  await browser.close();
  process.exit(uniq.some((e) => !e.startsWith('[warning]')) ? 1 : 0);
})();
