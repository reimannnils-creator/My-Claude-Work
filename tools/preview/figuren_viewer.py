"""figuren_viewer.py – baut den Offline-Betrachter für die Figuren v9 (eine HTML-Datei, ohne Netz, Touch und Maus).

Inhalt: alle 10 Figuren · Rundum-Ansicht zum Ziehen (24 Winkel × 3 Höhen) · 16 Ausdrücke mit denselben Teil-Bewegungen
wie in der App (Atmen, Blinzeln, Umherschauen, Winken, Hüpfen, Ohren, Schwanz, Effekte) · 4 Posen aus anderen Blickwinkeln.
Aufruf: python3 -I tools/preview/figuren_viewer.py QUELLE(Ordner mit SVGs + rig_v9.json) OUT.html
"""
import sys, os, json, re

ANIMALS = [('piks', 'piks', 'Piks', 'Igel', '#D7FFB8'), ('flitz', 'flitz', 'Flitz', 'Blaumeise', '#FFF0BE'), ('baer', 'char-baer', 'Bär Waldpost', 'Bär', '#DDF4FF'),
           ('fuchs', 'char-fuchs', 'Prof. Fuchs', 'Fuchs', '#DDF4FF'), ('nuss', 'char-nuss', 'Nuss', 'Eichhörnchen', '#D7FFB8'),
           ('bruno', 'char-bruno', 'Bruno Biber', 'Biber', '#FFDFE0'), ('otti', 'char-otti', 'Otti Otter', 'Otter', '#CCFAFF'),
           ('rocco', 'char-rocco', 'Rocco', 'Waschbär', '#F3E5FF'), ('tilda', 'char-tilda', 'Tilda', 'Schildkröte', '#FFF0BE'),
           ('hoppel', 'char-hoppel', 'Hoppel', 'Hase', '#F6D3E6')]
MOODS = [('idle', 'Ruhe'), ('happy', 'Fröhlich'), ('cheer', 'Jubeln'), ('wave', 'Winken'), ('proud', 'Stolz'), ('love', 'Verliebt'), ('laugh', 'Lachen'),
         ('wink', 'Zwinkern'), ('shy', 'Verlegen'), ('wow', 'Staunen'), ('think', 'Denken'), ('sad', 'Traurig'), ('angry', 'Sauer'), ('zap', 'Blitz'),
         ('sleep', 'Schlafen'), ('blink', 'Augen zu')]
POSES = [('jump', 'Sprung'), ('fly', 'Flug'), ('run', 'Lauf'), ('peek', 'Schauen')]


def inner(path):
    s = open(path).read()
    return s[s.index('>') + 1:s.rindex('</svg>')]


def main():
    src, out = sys.argv[1], sys.argv[2]
    rig = json.load(open(os.path.join(src, 'rig_v9.json')))
    data = {}
    for key, pre, title, animal, bg in ANIMALS:
        d = dict(title=title, animal=animal, bg=bg, rig=rig[key], moods={}, poses={}, turn=[[], [], []])
        for m, _ in MOODS:
            d['moods'][m] = inner(os.path.join(src, f'{pre}-{m}.svg'))
        for p, _ in POSES:
            d['poses'][p] = inner(os.path.join(src, f'{pre}-pose-{p}.svg'))
        for row, sfx in enumerate(['-d', '', '-u']):
            for i in range(24):
                f = os.path.join(src, f'{pre}-turn-{i:02d}{sfx}.svg')
                if not os.path.exists(f):
                    f = os.path.join(src, f'{pre}-turn-{i:02d}.svg')
                d['turn'][row].append(inner(f))
        data[key] = d
    html = TEMPLATE.replace('/*DATA*/', json.dumps(data, separators=(',', ':')).replace('</', '<\\/'))
    html = html.replace('/*ORDER*/', json.dumps([a[0] for a in ANIMALS]))
    html = html.replace('/*MOODS*/', json.dumps(MOODS, ensure_ascii=False)).replace('/*POSES*/', json.dumps(POSES, ensure_ascii=False))
    open(out, 'w').write(html)
    print('ok', out, f'{len(html) / 1e6:.1f} MB')


TEMPLATE = r'''<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>better/vok – Figuren</title>
<!-- GESTALTUNG
Zweck: Werkzeug zum Ansehen der Figuren – die Figur steht groß in der Mitte, alles andere ist Bedienung am unteren Rand (Daumenzone).
Farbe: Grund = Pastellton der gewählten Figur (aus der App), Schrift #4B4B4B, eine Aktionsfarbe #1CB0F6.
Form: Knöpfe mit „Lippe“ wie in der App (Radius 14, 4 px Lippe), sonst keine Karten und keine Schatten.
Schrift: runde Systemschrift, 3 Gewichte (500 Text, 700 Knöpfe, 900 Titel).
-->
<style>
:root{--ink:#4B4B4B;--muted:#777;--line:#E5E5E5;--blue:#1CB0F6;--blueD:#1899D6;--paper:#fff;--bg:#DDF4FF;--r:14px;--tap:46px}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
html,body{margin:0;height:100%;overscroll-behavior:none}
body{font:500 16px/1.4 ui-rounded,"SF Pro Rounded","Hiragino Maru Gothic ProN","Nunito","Segoe UI",system-ui,sans-serif;color:var(--ink);background:var(--bg);
  transition:background .35s;display:flex;flex-direction:column;height:100dvh;-webkit-user-select:none;user-select:none}
header{display:flex;align-items:baseline;gap:12px;padding:max(14px,env(safe-area-inset-top)) 20px 0}
h1{font-size:22px;font-weight:900;margin:0;letter-spacing:-.01em}
h1 small{font-size:15px;font-weight:700;color:var(--muted);margin-left:8px}
#angle{margin-left:auto;font-weight:700;color:var(--muted);font-variant-numeric:tabular-nums;font-size:14px}
#stage{flex:1;min-height:0;position:relative;touch-action:none;cursor:grab;display:flex;align-items:center;justify-content:center}
#stage.drag{cursor:grabbing}
#fig{height:min(100%,78vw);aspect-ratio:4/3;max-width:100%}
#fig svg{width:100%;height:100%;overflow:visible;display:block}
#shadow{position:absolute;left:50%;bottom:calc(50% - min(50%,39vw) * .93 + 2px);width:28%;max-width:240px;height:14px;border-radius:999px;background:rgba(0,0,0,.09);transform:translateX(-50%)}
#hint{position:absolute;left:0;right:0;bottom:6px;text-align:center;font-size:13px;font-weight:700;color:var(--muted);pointer-events:none;opacity:.9}
#panel{background:var(--paper);border-radius:22px 22px 0 0;padding:12px 0 max(12px,env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:10px}
.row{display:flex;gap:8px;overflow-x:auto;padding:2px 16px 6px;scrollbar-width:none}
.row::-webkit-scrollbar{display:none}
.lab{font-size:12px;font-weight:900;color:#AFAFAF;letter-spacing:.06em;padding:0 20px;margin-bottom:-4px}
button{font:inherit;color:inherit;border:0;background:none;cursor:pointer}
.chip{flex:none;min-height:var(--tap);padding:0 16px;border-radius:var(--r);background:#fff;border:2px solid var(--line);border-bottom-width:4px;font-weight:700;font-size:15px;white-space:nowrap}
.chip:active{transform:translateY(2px);border-bottom-width:2px;margin-bottom:2px}
.chip[aria-pressed=true]{border-color:var(--blue);background:#DDF4FF;color:var(--blueD)}
.who{flex:none;width:72px;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12px;font-weight:700;color:var(--muted)}
.who span.av{width:60px;height:60px;border-radius:50%;overflow:hidden;border:3px solid transparent;display:block}
.who[aria-pressed=true]{color:var(--blueD)}
.who[aria-pressed=true] span.av{border-color:var(--blue)}
.who svg{width:100%;height:100%}
.act{background:var(--blue);border-color:var(--blueD);border-style:solid;border-width:0 0 4px;color:#fff}
.act[aria-pressed=true]{background:var(--blueD);color:#fff}
@media (min-width:900px) and (orientation:landscape){
  body{flex-direction:row}
  header{position:absolute;left:0;top:0}
  #stage{flex:1}
  #panel{width:400px;border-radius:22px 0 0 22px;justify-content:center;padding:20px 0}
  .row{flex-wrap:wrap;overflow:visible}
  #fig{height:min(86%,60vw)}
  #shadow{bottom:calc(50% - min(43%,30vw) * .93 + 2px)}
}
@media (prefers-reduced-motion:reduce){body{transition:none}}
</style></head><body>
<header><h1 id="name">Piks<small id="animal">Igel</small></h1><span id="angle">0°</span></header>
<div id="stage" aria-label="Figur – zum Drehen ziehen"><div id="shadow"></div><div id="fig"></div><div id="hint">Ziehen: drehen · hoch/runter: von oben oder unten ansehen</div></div>
<div id="panel">
  <div class="row" id="who"></div>
  <div class="lab">AUSDRUCK</div><div class="row" id="moods"></div>
  <div class="lab">ANSICHT UND POSE</div><div class="row" id="views"></div>
</div>
<script>
const DATA=/*DATA*/;const ORDER=/*ORDER*/;const MOODS=/*MOODS*/;const POSES=/*POSES*/;
const $=s=>document.querySelector(s);const fig=$('#fig');
let cur='piks',mode='mood',mood='idle',pose=null,yaw=0,row=1,spin=false,talk=false,t0=performance.now(),moodStart=performance.now();
const REDUCE=matchMedia('(prefers-reduced-motion:reduce)').matches;

// ---- Bild setzen
function svgWrap(inner,vb){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+vb+'">'+inner+'</svg>'}
let parts={};
function show(){
  const d=DATA[cur];
  if(mode==='mood'){fig.innerHTML=svgWrap('<g id="root">'+d.moods[mood]+'</g>','-40 0 320 240');collect();}
  else if(mode==='pose'){fig.innerHTML=svgWrap(d.poses[pose],'0 0 320 240');parts={};}
  else{const i=((Math.round(yaw/15)%24)+24)%24;fig.innerHTML=svgWrap(d.turn[row][i],'0 0 320 240');parts={};}
  // Stimmungs-Dateien sind seitlich verschoben (Figur samt Schwanz mittig) – Drehachse zurück in die Mitte
  if(mode==='mood'){const dx=120-d.rig.body[0];fig.firstChild.setAttribute('viewBox',(-40-dx)+' 0 320 240');}
  $('#angle').textContent=mode==='turn'?(((Math.round(yaw/15)*15)%360+360)%360)+'°'+(row===2?' · von oben':row===0?' · von unten':''):'';
  document.body.style.setProperty('--bg',d.bg);$('#name').firstChild.textContent=d.title;$('#animal').textContent=d.animal;
}
function collect(){parts={};fig.querySelectorAll('g[class]').forEach(g=>{const c=g.getAttribute('class');(parts[c]=parts[c]||[]).push(g);
  if(g.getAttribute('opacity')==='0')g.dataset.hid='1';});}
function setT(cls,tr,op){(parts[cls]||[]).forEach(g=>{if(tr!==undefined)g.setAttribute('transform',tr||'');
  if(op!==undefined){if(op===null){g.dataset.hid?g.setAttribute('opacity','0'):g.removeAttribute('opacity')}else g.setAttribute('opacity',op)}});}
const rotAt=(a,p)=>`rotate(${a.toFixed(2)} ${p[0]} ${p[1]})`;
const scaleAt=(sx,sy,p)=>`translate(${p[0]} ${p[1]}) scale(${sx.toFixed(4)} ${sy.toFixed(4)}) translate(${-p[0]} ${-p[1]})`;

// ---- Bewegungs-Helfer (wie MascotMotion in der App)
const ease=x=>{const c=Math.max(0,Math.min(1,x));return c*c*(3-2*c)};
const wave=(t,p)=>0.5-0.5*Math.cos(2*Math.PI*t/p);
function rnd(i,s){let x=Math.sin(i*127.1+s*311.7)*43758.5453;return x-Math.floor(x)}
function irregular(t,seed,mn,mx){let acc=0,i=0;for(;i<4000;i++){const d=mn+(mx-mn)*rnd(i,seed);if(acc+d>t)break;acc+=d}return{index:i,since:t-acc}}
function breath(t,p){const u=((t%p)+p)%p/p;return u<.42?ease(u/.42):1-ease((u-.42)/.58)}
function kf(u,fr){if(u<=fr[0][0])return fr[0][1];for(let i=1;i<fr.length;i++){if(u<=fr[i][0]){const a=fr[i-1],b=fr[i];return a[1]+(b[1]-a[1])*ease((u-a[0])/(b[0]-a[0]))}}return fr[fr.length-1][1]}
function hop(t,d,count,h){const tot=d*count;if(t<0||t>=tot)return{dy:0,sx:1,sy:1};const u=(t%d)/d;
  const dy=kf(u,[[0,0],[.18,0],[.5,-.16*h],[.82,0],[1,0]]);const sy=kf(u,[[0,1],[.16,.9],[.4,1.07],[.8,1],[.9,.93],[1,1]]);return{dy,sx:2-sy,sy}}
const SEED={piks:11,flitz:23,baer:37,fuchs:51,nuss:61,bruno:73,otti:83,rocco:97,tilda:103,hoppel:113};

function animate(now){
  requestAnimationFrame(animate);
  if(spin&&mode==='turn'){yaw+=360/(1.9*60);showTurnOnly();}
  if(mode!=='mood'||REDUCE)return;
  const d=DATA[cur],R=d.rig,sd=SEED[cur],tg=(now-t0)/1000,t=(now-moodStart)/1000,m=mood,H=240;
  const P=k=>R[k]||[120,120];
  // ganze Figur
  let dy=0,sx=1,sy=1,rot=0,dx=0;
  if(m==='happy'){const h=hop(t,.56,1,H);dy=h.dy;sx=h.sx;sy=h.sy;if(t>.56)dy=-.012*H*wave(t,1.4)}
  else if(m==='cheer'){if(t<1.86){const h=hop(t,.62,3,H);dy=h.dy;sx=h.sx;sy=h.sy;rot=(Math.floor(t/.62)%2?1:-1)*4*Math.sin(Math.PI*(t%.62)/.62)}else{const h=hop((t-1.86)%1.3,.5,1,H*.6);dy=h.dy;sx=h.sx;sy=h.sy}}
  else if(m==='sad'){const k=ease(t/.5);sx=1+.025*k;sy=1-.035*k;rot=1.2*Math.sin(tg*.9)}
  else if(m==='think'){rot=-2.5+Math.sin(tg*.8)}
  else if(m==='sleep'){const w=wave(tg,3.6);sx=1+.015*w;sy=1-.02*w;rot=3}
  else if(m==='zap'){const u=(tg%.5)/.5;dy=kf(u,[[0,0],[.38,-.1*H],[.7,0],[1,0]]);sx=kf(u,[[0,1],[.38,.96],[.7,1.06],[1,1]]);sy=kf(u,[[0,1],[.38,1.06],[.7,.94],[1,1]]);dx=Math.floor(tg/.05)%2?-1.5:1.5}
  else if(m==='proud'){const k=Math.min(1,t/.5);sy=1+.03*k+.008*Math.sin(tg*2*Math.PI/1.8);sx=1-.012*k}
  else if(m==='love'){rot=3*Math.sin(tg*2*Math.PI/1.7);dy=-.01*H*wave(tg,1.7)}
  else if(m==='laugh'){const w=Math.abs(Math.sin(tg*2*Math.PI/.34));dy=-.022*H*w;sy=1-.02*(1-w);rot=2.5*Math.sin(tg*2*Math.PI/.68)}
  else if(m==='wow'){if(t<.42){const h=hop(t,.42,1,H*.7);dy=h.dy;sx=h.sx;sy=h.sy}}
  else if(m==='angry'){dx=Math.floor(tg/.06)%2?-.8:.8;const u=tg%1.2;if(u<.24){sy=1-.05*Math.sin(Math.PI*u/.24);sx=1+.03*Math.sin(Math.PI*u/.24)}}
  else if(m==='wink'){if(t<.5){const h=hop(t,.5,1,H*.5);dy=h.dy;sx=h.sx;sy=h.sy}}
  else if(m==='shy'){rot=2.5*Math.sin(tg*2*Math.PI/2.6)}
  else if(m==='wave'){rot=2*Math.sin(tg*2*Math.PI/.9)}
  else if(cur==='flitz'){dy=-.02*H*wave(tg+.4,2.8)}
  if(talk)dy+=-.015*H*wave(tg,.9);
  const A=[R.body[0],223];
  const root=fig.querySelector('#root');if(root)root.setAttribute('transform',`translate(${dx.toFixed(2)} ${dy.toFixed(2)}) ${rotAt(rot,A)} ${scaleAt(sx,sy,A)}`);
  // Atmen, Kopf
  const bp=m==='sleep'?4.6:3.6+(sd%5)*.12,br=breath(tg,bp),dep=m==='sleep'?.035:.02;
  setT('body',scaleAt(1-dep*.35*br,1+dep*br,P('body')));
  let hr=2*Math.sin(tg*2*Math.PI/(5.3+(sd%3)*.4)),hd=0;
  if(m==='think')hr=-6+1.5*Math.sin(tg*1.1);else if(m==='sad'){hr=5;hd=3}else if(m==='sleep'){hr=7+1.5*Math.sin(tg*1.7);hd=4}else if(m==='cheer'||m==='happy')hr=4*Math.sin(tg*2*Math.PI/.9);
  if(talk){hr+=3*Math.sin(tg*2*Math.PI/.62);hd-=1.5*wave(tg,.31)}
  hd-=(m==='sleep'?2.2:1.2)*breath(tg-.15,bp);
  if(cur==='tilda'&&(m==='idle'||m==='blink'))hd+=2*wave(tg,4.6);
  setT('head',`translate(0 ${hd.toFixed(2)}) ${rotAt(hr,P('head'))}`);
  // Blinzeln, Blick
  const openMood=['idle','think','sad','zap','happy','proud','wow','angry','shy','wave'].includes(m);
  let closed=false;
  if(openMood&&m!=='zap'){const b=irregular(tg,sd,2,6),dbl=rnd(b.index,sd+3)<.25;closed=b.since<.12||(dbl&&b.since>.22&&b.since<.33)}
  setT('eyes',undefined,closed?0:null);setT('eyes-closed',undefined,closed?1:null);
  if(closed)setT('pupils','',0);
  else if(openMood&&m!=='think'){const lk=irregular(tg+1.3,sd+7,1.6,3.4),T=[[0,0],[3.2,-1.2],[-3,1],[2,2.2],[-1.5,-2],[0,0]];
    const c=T[lk.index%T.length],p=T[(lk.index+T.length-1)%T.length],k=ease(lk.since/.12);let px=p[0]+(c[0]-p[0])*k,py=p[1]+(c[1]-p[1])*k;if(talk)px=py=0;
    setT('pupils',`translate(${px.toFixed(2)} ${py.toFixed(2)})`,null)}
  else setT('pupils','',null);
  // Mund
  if(talk){const open=rnd(Math.floor(tg/.11),sd+11)>.38;setT('mo',undefined,open?0:null);setT('mo-talk',undefined,open?1:null)}else{setT('mo',undefined,null);setT('mo-talk',undefined,null)}
  // Arme / Flügel
  const flap=cur==='flitz';let l=0,r=0;
  if(['idle','blink','sleep','sad'].includes(m)){l=3*Math.sin(tg*1.3);r=-3*Math.sin(tg*1.3+.8);if(flap&&m==='idle'){const f=irregular(tg,sd+19,4.5,7.5);if(f.since<.6){const w=Math.sin(f.since*2*Math.PI/.15);l+=22*w;r-=22*w}}}
  else if(m==='happy'){const k=t<1.6?1:.4;r=-16*k*Math.sin(t*2*Math.PI/.5);l=flap?16*k*Math.sin(t*2*Math.PI/.5):4*Math.sin(tg)}
  else if(m==='cheer'){const per=flap?.22:.45,amp=flap?34:24;r=-amp*Math.sin(tg*2*Math.PI/per);l=amp*Math.sin(tg*2*Math.PI/per+(flap?0:.6))}
  else if(m==='think'){r=-4*wave(tg,.7)*(irregular(tg,sd+5,2,3.5).since<1.4?1:0)}
  else if(m==='zap'){l=Math.floor(tg/.06)%2?-6:6;r=-l}
  else if(m==='wave'){r=-22*Math.sin(t*2*Math.PI/.46);l=3*Math.sin(tg*1.3)}
  else if(m==='wink'){r=-10*Math.sin(t*2*Math.PI/.6)*(t<1.8?1:.3)}
  else if(m==='proud'){l=5*Math.sin(tg*2*Math.PI/.9);r=-l}
  else if(m==='laugh'){l=7*Math.sin(tg*2*Math.PI/.34);r=-9*Math.sin(tg*2*Math.PI/.34+.5)}
  else if(m==='angry'){l=Math.floor(tg/.08)%2?-4:4;r=-l}
  else{l=2.5*Math.sin(tg*1.6);r=-2.5*Math.sin(tg*1.6+.6)}
  const an=flap?'wing':'arm';setT(an+'-l',rotAt(l,P(an+'-l')));setT(an+'-r',rotAt(r,P(an+'-r')));
  // Ohren, Schwanz, Stacheln, Schopf
  const tw=irregular(tg,sd+41,3.5,6.5),twitch=tw.since<.36?kf(tw.since/.36,[[0,0],[.3,-12],[.65,6],[1,0]]):0,joy=['happy','cheer','laugh','love'].includes(m);
  if(cur==='hoppel'){setT('ear-l',rotAt(twitch*1.3+(joy?6*Math.sin(tg*2*Math.PI/.4):0),P('ear-l')));setT('ear-r',rotAt(-(joy?6*Math.sin(tg*2*Math.PI/.4):0)-twitch*.5,P('ear-r')))}
  else{setT('ear-l',rotAt(twitch*.8,P('ear-l')));setT('ear-r',rotAt(-.6*twitch,P('ear-r')))}
  if(cur==='piks'){let sc=1+.03*wave(tg,3.1),ro=0;if(m==='zap')sc=Math.floor(tg/.07)%2?1.14:1.08;if(joy)ro=3*Math.sin(tg*2*Math.PI/.3);if(m==='sad')sc=.97;setT('spikes',`${rotAt(ro,P('spikes'))} ${scaleAt(sc,sc,P('spikes'))}`)}
  if(cur==='flitz'){const cr=irregular(tg,sd+13,2.6,4.2);let c=cr.since<.4?kf(cr.since/.4,[[0,0],[.3,-10],[.7,7],[1,0]]):0;if(joy)c=8*Math.sin(tg*2*Math.PI/.3);if(m==='zap')c=Math.floor(tg/.06)%2?6:-6;setT('crest',rotAt(c,P('crest')));
    const tf=irregular(tg,sd+17,2.8,4.6);setT('tail',rotAt(tf.since<.45?kf(tf.since/.45,[[0,0],[.3,-14],[.6,9],[1,0]]):0,P('tail')))}
  if(['fuchs','rocco','nuss','otti'].includes(cur)){const amp=cur==='nuss'?4:6;let wag=amp*Math.sin(tg*2*Math.PI/(cur==='nuss'?2.8:2.2));if(joy)wag=(amp+8)*Math.sin(tg*2*Math.PI/.42);if(m==='sad'||m==='sleep')wag=1.5*Math.sin(tg);setT('tail',rotAt(wag,P('tail')))}
  if(cur==='bruno'){const kn=irregular(tg,sd+5,3.5,6);let s=kn.since<.5?kf(kn.since/.5,[[0,0],[.35,-12],[.6,2],[1,0]]):0;if(joy)s=-8*wave(tg,.36);setT('tail',rotAt(s,P('tail')))}
  // Effekte
  if(m==='cheer'||m==='proud'||m==='wow'){const w=wave(tg,.8);setT('fx',scaleAt(.9+.2*w,.9+.2*w,[R.body[0],60]),.6+.4*w)}
  else if(m==='sleep'){const u=(tg%2.4)/2.4;setT('fx',`translate(0 ${(-10*u).toFixed(2)})`,u<.15?u/.15:u>.8?(1-u)/.2:1)}
  else if(m==='sad'){const u=(tg%2.2)/2.2;setT('fx',`translate(0 ${(14*u).toFixed(2)})`,u>.75?(1-u)/.25:1)}
  else if(m==='zap'){setT('fx','',Math.floor(tg/.08)%3===0?.35:1)}
  else if(m==='think'){setT('fx',`translate(0 ${(-3*wave(tg,1.6)).toFixed(2)})`)}
  else if(m==='love'){const u=(tg%1.8)/1.8;setT('fx',`translate(0 ${(-12*u).toFixed(2)})`,u<.15?u/.15:u>.7?(1-u)/.3:1)}
}
function showTurnOnly(){const i=((Math.round(yaw/15)%24)+24)%24;if(showTurnOnly.last!==i+'/'+row+cur){showTurnOnly.last=i+'/'+row+cur;show()}}

// ---- Bedienung
function press(sel,pred){document.querySelectorAll(sel).forEach(b=>b.setAttribute('aria-pressed',pred(b)?'true':'false'))}
function refresh(){press('#who button',b=>b.dataset.k===cur);press('#moods button',b=>mode==='mood'&&b.dataset.k===mood);
  press('#views button',b=>(b.dataset.k==='spin'&&spin)||(b.dataset.k==='talk'&&talk&&mode==='mood')||(mode==='pose'&&b.dataset.k===pose)||(b.dataset.k==='front'&&mode==='turn'&&!spin&&Math.round(yaw/15)%24===0&&row===1));
  $('#hint').style.display=mode==='turn'?'':'none';show()}
function build(){
  ORDER.forEach(k=>{const b=document.createElement('button');b.className='who';b.dataset.k=k;const d=DATA[k];
    b.innerHTML='<span class="av" style="background:'+d.bg+'"><svg viewBox="'+(d.rig.body[0]-75)+' 20 150 150">'+d.moods.idle+'</svg></span>'+d.title.split(' ').pop();
    b.onclick=()=>{cur=k;moodStart=performance.now();showTurnOnly.last='';if(mode==='turn'&&!REDUCE){spinOnce()}refresh()};$('#who').appendChild(b)});
  MOODS.forEach(([k,n])=>{const b=document.createElement('button');b.className='chip';b.dataset.k=k;b.textContent=n;b.onclick=()=>{mode='mood';mood=k;spin=false;moodStart=performance.now();refresh()};$('#moods').appendChild(b)});
  const V=[['front','Rundum ansehen','act'],['spin','Drehen'],['talk','Sprechen']].concat(POSES.map(p=>[p[0],p[1]]));
  V.forEach(([k,n,c])=>{const b=document.createElement('button');b.className='chip'+(c?' '+c:'');b.dataset.k=k;b.textContent=n;
    b.onclick=()=>{if(k==='front'){mode='turn';yaw=0;row=1;spin=false}else if(k==='spin'){if(mode!=='turn'){mode='turn';row=1}spin=!spin}
      else if(k==='talk'){if(mode!=='mood'){mode='mood'}talk=!talk}else{mode='pose';pose=k;spin=false}showTurnOnly.last='';refresh()};$('#views').appendChild(b)});
}
let once=null;function spinOnce(){const s=performance.now(),from=yaw+360,to=yaw;cancelAnimationFrame(once);(function step(n){const u=Math.min(1,(n-s)/1300),e=1-Math.pow(1-u,3);yaw=from+(to-from)*e;showTurnOnly();if(u<1)once=requestAnimationFrame(step)})(s)}
// Ziehen: waagerecht drehen, senkrecht Blickhöhe
const stage=$('#stage');let drag=null;
stage.addEventListener('pointerdown',e=>{stage.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,yaw,row,moved:false,vx:0,lx:e.clientX,lt:performance.now()};stage.classList.add('drag');spin=false});
stage.addEventListener('pointermove',e=>{if(!drag)return;const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<6)return;
  if(!drag.moved){drag.moved=true;if(mode!=='turn'){mode='turn';drag.yaw=0;drag.row=1;refresh()}}
  const now=performance.now();drag.vx=(e.clientX-drag.lx)/Math.max(1,now-drag.lt);drag.lx=e.clientX;drag.lt=now;
  yaw=drag.yaw+dx*.55;row=Math.max(0,Math.min(2,drag.row+Math.round(dy/90)));showTurnOnly();
  $('#angle').textContent=(((Math.round(yaw/15)*15)%360+360)%360)+'°'+(row===2?' · von oben':row===0?' · von unten':'')});
function endDrag(){if(!drag)return;stage.classList.remove('drag');const v=drag.vx;const moved=drag.moved;drag=null;if(!moved)return;
  // Auslaufen mit Reibung, dann auf 15° einrasten
  let vel=v*.55*16;(function coast(){if(drag||spin)return;vel*=.93;yaw+=vel;showTurnOnly();if(Math.abs(vel)>.4)requestAnimationFrame(coast);else{yaw=Math.round(yaw/15)*15;showTurnOnly.last='';refresh()}})()}
stage.addEventListener('pointerup',endDrag);stage.addEventListener('pointercancel',endDrag);
addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){if(mode!=='turn'){mode='turn';yaw=0;row=1}yaw+=e.key==='ArrowRight'?15:-15;showTurnOnly.last='';refresh()}
  if(e.key==='ArrowUp'||e.key==='ArrowDown'){if(mode!=='turn'){mode='turn';yaw=0}row=Math.max(0,Math.min(2,row+(e.key==='ArrowUp'?1:-1)));showTurnOnly.last='';refresh()}});
build();refresh();requestAnimationFrame(animate);
window.__set=(c,mo,md,y,r,p)=>{cur=c;mode=mo;if(md)mood=md;if(y!==undefined)yaw=y;if(r!==undefined)row=r;if(p)pose=p;showTurnOnly.last='';refresh()};
window.__time=(ms)=>{t0=performance.now()-ms;moodStart=performance.now()-ms};
</script></body></html>
'''

if __name__ == '__main__':
    main()
