import sys,time,json
from playwright.sync_api import sync_playwright
# t_app.py datei breite hoehe  mode|size|steps|prompt|seed ...
f,w,h=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1)
    g.on('console',lambda m:print('JS',m.text[:300]) if m.type in('error',) else None);g.on('pageerror',lambda e:print('FEHLER',str(e)[:500]));g.goto('file://'+f);time.sleep(.6);g.screenshot(path=f'/tmp/ui_{w}.png')
    for k,a in enumerate(sys.argv[4:]):
        m,s,st,pr,se,*vs=a.split('|');vs=vs[0] if vs else '0';g.evaluate('''([m,s,st,pr,se,vs])=>{$('zt').value=vs;const c=(n,v)=>{const e=document.querySelector(`input[name=${n}][value="${v}"]`);e.checked=true;e.dispatchEvent(new Event('change'))};c('m',m);c('s',s);$('st').value=st;$('p').value=pr;$('se').value=se;hinweis();window.H=$('hin').textContent;}''',[m,s,st,pr,se,vs]);print(g.evaluate('window.H'))
        t=time.time();g.click('#los')
        while g.evaluate('busy') and time.time()-t<3400: time.sleep(1)
        print(m,s,round(time.time()-t),'s',g.evaluate("$('hin').textContent+' | '+$('feh').textContent+' | live '+nn.live+' '+(nn.gl.getError())"))
        import base64
        d=g.evaluate("$('bild').toDataURL('image/png')");open(f'/tmp/r{k}.png','wb').write(base64.b64decode(d.split(',')[1]));g.screenshot(path=f'/tmp/ui_{w}_{k}.png',full_page=False)
        n=g.evaluate("$('stufen').children.length")
        for i in range(n):
            d=g.evaluate("i=>$('stufen').children[i].querySelector('canvas').toDataURL('image/png')",i);open(f'/tmp/r{k}_s{i}.png','wb').write(base64.b64decode(d.split(',')[1]))
    b.close()
