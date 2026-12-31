import sys,time,base64
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']);g=b.new_page(viewport={'width':390,'height':844});g.on('pageerror',lambda e:print('FEHLER',str(e)[:400]));g.on('console',lambda m:print('JS',m.text[:200]) if m.type=='error' else None);g.goto('file:///home/claude/own/out/bildwerk.html');time.sleep(.5)
    for k,f in enumerate(sys.argv[1:]):
        t=time.time();g.set_input_files('#ein',f);time.sleep(1)
        while g.evaluate('busy'):time.sleep(.5)
        print(f,round(time.time()-t,1),'s',g.evaluate("$('hin').textContent+' | '+($('feh').hidden?'':$('feh').textContent)+' | live '+nn.live+' '+nn.gl.getError()+' '+$('bild').width+'x'+$('bild').height"));d=g.evaluate("$('bild').toDataURL('image/png')");open(f'/tmp/fr{k}.png','wb').write(base64.b64decode(d.split(',')[1]));g.screenshot(path=f'/tmp/ui_frei{k}.png')
    b.close()
