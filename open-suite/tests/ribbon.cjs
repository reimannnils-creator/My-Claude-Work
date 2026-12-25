// Klickt jeden Befehl im Menüband einer App an und meldet JavaScript-Fehler. Aufruf: node tests/ribbon.cjs opendocs [URL der App]
const {chromium}=require('playwright');
(async()=>{const a=process.argv[2];const b=await chromium.launch();let total=0,bad=[];
const ctx=await b.newContext({viewport:{width:1500,height:900},acceptDownloads:true});await ctx.grantPermissions(['clipboard-read','clipboard-write']);
const open=async()=>{const p=await ctx.newPage();p.__err=[];p.on('pageerror',e=>p.__err.push(e.message));p.on('console',m=>m.type()==='error'&&!/Failed to load resource|favicon/.test(m.text())&&p.__err.push('console: '+m.text()));p.on('dialog',d=>d.dismiss().catch(()=>{}));p.on('popup',x=>x.close().catch(()=>{}));
await p.goto((process.argv[3]||`http://127.0.0.1:8123/apps/${a}/index.html`)+"#beispiel");await p.waitForTimeout(1300);return p};
let p=await open();const tabs=await p.$$eval('#ostabs .tab:not(.file)',e=>e.map(x=>x.dataset.tab));await p.close();
for(const t of tabs){p=await open();await p.click(`#ostabs .tab[data-tab="${t}"]`);
 const n=await p.$$eval('.os-rib .pane:not([hidden]) .rgi button',e=>e.length);
 for(let i=0;i<n;i++){
  const info=await p.evaluate(i=>{const bs=[...document.querySelectorAll('.os-rib .pane:not([hidden]) .rgi button')];const b=bs[i];if(!b)return null;return {label:b.dataset.rl||b.title||b.textContent.trim(),menu:!!b.closest('.os-menu')}},i);if(!info)continue;
  const btn=(await p.$$('.os-rib .pane:not([hidden]) .rgi button'))[i];
  const run=async(lab)=>{total++;await p.waitForTimeout(60);const errs=p.__err.splice(0);if(errs.length)bad.push(`${t} › ${lab}: ${errs[0].slice(0,140)}`);
    if(await p.$('.present')){await p.keyboard.press('Escape');await p.waitForTimeout(80);}
    const dlg=await p.$('.os-dlg');if(dlg){await p.keyboard.press('Escape');await p.waitForTimeout(40);} const dl2=await p.$('.os-dlg');if(dl2)await dl2.evaluate(e=>e.remove());};
  try{
   if(info.menu){await btn.click({timeout:2000});const items=await p.$$('body > .os-pop.open button');const cnt=items.length;
     for(let k=0;k<cnt;k++){const its=await p.$$('body > .os-pop.open button');if(!its[k]){await btn.click({timeout:2000});continue;}const lab=await its[k].textContent();try{await its[k].click({timeout:2000});}catch(e){bad.push(`${t} › ${info.label} › ${lab.trim()}: Klick fehlgeschlagen`);}await run(`${info.label} › ${lab.trim().slice(0,30)}`);
       if(k<cnt-1){await btn.click({timeout:2000});}}
     await p.keyboard.press('Escape');
   } else {await btn.click({timeout:2000});await run(info.label);}
  }catch(e){bad.push(`${t} › ${info.label}: ${String(e.message).split('\n')[0].slice(0,100)}`);}
 }
 await p.close();}
console.log(a,'Befehle getestet:',total,'Fehler:',bad.length);bad.forEach(x=>console.log(' -',x));await b.close()})();
