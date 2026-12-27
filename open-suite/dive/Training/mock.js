// Nachgebaute Claude-API, nur auf 127.0.0.1. Prüft jede Anfrage streng.
const http=require('http'),fs=require('fs');let n=0,busy=0;const msgs=new Map();const log=[];
const text=t=>[{type:'text',text:t}];
const tools=(...a)=>a.map(([name,raw,comp=true])=>({type:'tool_use',id:'toolu_'+(++n),name,raw,...(comp?{toolset_name:'computer'}:{})}));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function reply(res,blocks,stop,opt={}){const id='msg_'+(++n);res.writeHead(200,{'content-type':'text/event-stream'});
 const s=o=>res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
 s({type:'message_start',message:{id,model:opt.model||'claude-haiku-5-5',usage:{input_tokens:10,cache_read_input_tokens:opt.cached||0}}});
 const all=[{type:'thinking',thinking:'',signature:'SIG'+n},...blocks];
 for(let i=0;i<all.length;i++){const b=all[i];if(i>1&&opt.gap)await wait(opt.gap);if(i>1&&opt.cut){res.destroy();return}const {raw,...c}=b;
  if(b.type==='text'){s({type:'content_block_start',index:i,content_block:{type:'text',text:''}});for(const p of b.text.match(/.{1,4}/gs))s({type:'content_block_delta',index:i,delta:{type:'text_delta',text:p}});}
  else if(b.type==='thinking'){s({type:'content_block_start',index:i,content_block:{type:'thinking',thinking:'',signature:''}});s({type:'content_block_delta',index:i,delta:{type:'signature_delta',signature:b.signature}});}
  else{s({type:'content_block_start',index:i,content_block:{...c,input:{}}});for(const p of raw.match(/.{1,5}/gs)){if(opt.slow)await wait(opt.slow);s({type:'content_block_delta',index:i,delta:{type:'input_json_delta',partial_json:p}})}}
  s({type:'content_block_stop',index:i});}
 s({type:'message_delta',delta:{stop_reason:stop},usage:{output_tokens:5}});s({type:'message_stop'});res.end();return{id,all};}
let proofs=0;
const fail=(res,st,type,code,m)=>{res.writeHead(st,{'content-type':'application/json'});res.end(JSON.stringify({type:'error',error:{type,message:m||type,...(code?{details:{error_code:code}}:{})}}));};
http.createServer((q,res)=>{let d='';q.on('data',x=>d+=x);q.on('end',async()=>{
 if(q.url==='/v1/models')return res.end('{"data":[]}');
 const bad=m=>{log.push('VERSTOSS '+m);fail(res,400,'invalid_request_error',null,'VERSTOSS '+m)};
 let b;try{b=JSON.parse(d)}catch{return bad('kaputtes JSON')}
 if(q.headers['x-api-key']!=='test'||q.headers['anthropic-version']!=='2026-10-21')return bad('Kopfzeilen');
 if(d.includes('@@RAW'))return bad('Platzhalter übrig');
 let conv;
 if(b.thinking?.type==='disabled'?b.tool_choice?.type!=='any':b.tool_choice)return bad('tool_choice passt nicht zum Nachdenken');
 const strong=b.model==='claude-sonnet-5-6';
 if(strong&&(b.thinking&&b.thinking.type!=='adaptive'||b.output_config?.effort!=='low'))return bad('Sonnet: Nachdenken lässt sich nicht abstellen, Stufe low');
 if(b.output_config?.format){ // Nachprüfen
  const f=b.output_config.format,ask=JSON.stringify(b.messages);
  if(!strong||f.type!=='json_schema'||f.schema.additionalProperties!==false||b.tools||b.stream||!ask.includes('"image"')||q.headers['anthropic-beta']!=='server-side-fallback-2026-07-01')return bad('Prüfanfrage falsch');
  proofs++;log.push('PRÜFUNG '+proofs);await wait(ask.includes('Szenario spät')?250:40);
  const ok=!(ask.includes('Szenario spät')||ask.includes('Szenario prüfung')&&!ask.includes('Klicke „C“'));
  res.writeHead(200,{'content-type':'application/json'});
  return res.end(JSON.stringify({content:[{type:'thinking',thinking:'',signature:'x'},{type:'text',text:JSON.stringify({fertig:ok,fehlt:ok?'':'C ist noch nicht angeklickt.'})}],stop_reason:'end_turn',usage:{input_tokens:1000,output_tokens:50}}));}
 if(b.max_tokens===0)return res.end('{"content":[]}');
 log.push('ANFRAGE '+(b.thread?.type||'ohne')+' '+JSON.stringify(b.messages.at(-1).content.filter(c=>c.type==='text').map(c=>c.text.slice(0,400))));
 if(b.thread?.type==='continue'){if(b.system||b.tools)return bad('system/tools bei continue');const p=msgs.get(b.thread.previous_message_id);if(!p)return bad('unbekannte id');if(p.scene==='weg'&&!p.gone){p.gone=true;log.push('404 geschickt');return fail(res,404,'not_found_error','thread_not_found')}conv=[...p.conv,...b.messages];}
 else{if(!b.system||!b.tools)return bad('system/tools fehlen');conv=b.messages;if(conv.length>1)log.push('Verlauf neu geschickt ('+conv.length+')');}
 for(let i=0;i<conv.length;i++){if(conv[i].role!==(i%2?'assistant':'user'))return bad('Reihenfolge');
  if(i%2){const uses=conv[i].content.filter(c=>c.type==='tool_use'),next=conv[i+1]?.content||[];
   if(conv[i].content[0].type!=='thinking'||!/^SIG/.test(conv[i].content[0].signature))return bad('Denkblock verändert');
   uses.forEach((u,k)=>{const r=next[k];if(r?.type!=='tool_result'||r.tool_use_id!==u.id)conv.bad='Ergebnis fehlt';else if(r.toolset_name!==u.toolset_name)conv.bad='toolset_name fehlt'});}}
 if(conv.bad)return bad(conv.bad);
 const last=conv.at(-1).content,found=[...JSON.stringify(last.filter(c=>c.type==='text')).matchAll(/Szenario ([\wäöüß]+)/g)].map(m=>m[1]);
 const prev=b.thread?.type==='continue'?msgs.get(b.thread.previous_message_id)?.scene:([...JSON.stringify(conv).matchAll(/Szenario ([\wäöüß]+)/g)].at(-1)||[])[1];
 const scene=found.at(-1)||prev;let blocks,stop='end_turn',opt={};const nachgeprüft=JSON.stringify(last).includes('Beim Nachprüfen');const all=JSON.stringify(last);
 if(found.length)switch(scene){
  case'prüfung':case'spät':blocks=nachgeprüft?tools(['click_on','{"name":"C"}',false],['fertig','{"satz":"Jetzt stimmt es","stand":"erledigt"}',false]):tools(['click_on','{"name":"A"}',false],['click_on','{"name":"B"}',false],['fertig','{"satz":"Erledigt","stand":"erledigt"}',false]);stop='tool_use';break;
  case'stärke':blocks=tools(['fertig',JSON.stringify({satz:b.model,stand:'erledigt'}),false]);stop='tool_use';break;
  case'schwer':blocks=strong?(all.includes('Die Aufgabe des Nutzers')?tools(['key','{"text":"1"}'],['fertig','{"satz":"Sonnet war es","stand":"erledigt"}',false]):text('falsch übergeben')):tools(['fertig','{"satz":"","stand":"schwer"}',false],['key','{"text":"x"}']);stop='tool_use';break;
  case'einfach':blocks=tools(['key','{"text": "cmd+t"}'],['type','{"text": "wetter\\n"}']);stop='tool_use';break;
  case'lang':blocks=tools(...[1,2,3,4,5,6].map(i=>['key',`{"text":"${i}"}`]));stop='tool_use';break;
  case'langsam':await new Promise(r=>setTimeout(r,3000));blocks=text('Zu spät');break;
  case'neu':blocks=tools(['fertig','{"satz":"Neu verstanden","stand":"erledigt"}',false]);stop='tool_use';break;
  case'gerede':blocks=tools(['fertig','{"satz":"","stand":"nicht_gemeint"}',false]);stop='tool_use';break;
  case'wissen':blocks=tools(['fertig','{"satz":"Es ist drei Uhr","stand":"antwort"}',false]);stop='tool_use';break;
  case'danach':blocks=all.includes('weitergesprochen')?tools(['key','{"text":"9"}'],['fertig','{"satz":"Auch das","stand":"erledigt"}',false]):tools(['fertig','{"satz":"","stand":"danach"}',false]);stop='tool_use';break;
  case'weg':blocks=tools(['key','{ "text" : "a" }']);stop='tool_use';break;
  case'voll':if(busy++<1)return fail(res,529,'overloaded_error');blocks=text('Doch noch');break;
  case'nein':blocks=[];stop='refusal';break;
  case'schlüssel':return fail(res,401,'authentication_error');
  case'fertig':blocks=tools(['key','{"text":"cmd+t"}'],['fertig','{"satz":"Tab ist da"}',false]);stop='tool_use';break;
  case'app':blocks=tools(['open_app','{"name":"Pages"}',false],['fertig','{"satz":"Pages ist offen"}',false]);stop='tool_use';break;
  case'offen':blocks=tools(['open_app','{"name":"Safari"}',false],['key','{"text":"cmd+l"}']);stop='tool_use';break;
  case'strom':blocks=tools(['key','{"text":"1"}'],['key','{"text":"2"}'],['fertig','{"satz":"Beide"}',false]);stop='tool_use';opt={gap:600};break;
  case'riss':if(all.includes('schon ausgeführt')){blocks=tools(['fertig','{"satz":"Weiter nach dem Riss"}',false]);stop='tool_use';break}blocks=tools(['key','{"text":"1"}'],['key','{"text":"2"}']);stop='tool_use';opt={gap:100,cut:1};break;
  case'viel':if(all.includes('mittendrin')){blocks=tools(['fertig','{"satz":"Lange Aufgabe geschafft"}',false]);stop='tool_use';break}blocks=tools(['key','{"text":"7"}']);stop='tool_use';opt={cached:70000};break;
  case'punkte':blocks=tools(['click_on','{"name":"Sichern …","schluss":"Gesichert"}',false]);stop='tool_use';break;
  case'dialog':case'schluss':blocks=tools(['click_on','{"name":"Weiter","schluss":"Weiter geklickt"}',false]);stop='tool_use';break;
  case'frage':blocks=tools(['fertig','{"satz":"Soll ich ein neues Dokument anlegen?","stand":"erledigt"}',false]);stop='tool_use';break;
  case'laden':blocks=tools(['open_url','{"url":"https://example.com"}',false],['fertig','{"satz":"Die Seite lädt noch","stand":"erledigt"}',false]);stop='tool_use';break;
  case'stur':if(b.thinking?.type!=='disabled'){log.push('denkt nach');blocks=tools(['key','{"text":"esc"}'],['fertig','{"satz":"Geht wirklich","stand":"erledigt"}',false])}else blocks=tools(['fertig','{"satz":"Das geht nicht","stand":"geht_nicht"}',false]);stop='tool_use';break;
  case'kauf':blocks=tools(['fertig','{"satz":"Soll ich das für 5 Euro kaufen?","stand":"brauche_nutzer"}',false]);stop='tool_use';break;
  case'brief':blocks=tools(['write','{"text": "Liebe Oma,\\n\\u201efrohe\\u201c Weihnachten \\ud83c\\udf84 w\\u00fcnscht dir \\\\Nils/!"}',false],['fertig','{"satz":"Brief steht","stand":"erledigt"}',false]);stop='tool_use';opt={slow:12};break;
  case'voraus':if(all.includes('ging nicht')){blocks=tools(['click_on','{"name":"Tabelle"}',false],['fertig','{"satz":"Anders gelöst","stand":"erledigt"}',false]);stop='tool_use';break}blocks=tools(['click_on','{"name":"Tabelle"}',false]);stop='tool_use';break;
  case'würfel':blocks=tools(['add_cubes','{"new_model": true, "cubes": [{"name": "kopf", "position": [-4, 24, -4], "size": [8, 8, 8]}, {"name": "arm {links}", "position": "[4, 12, -2]", "size": {"x": 4, "y": 12, "z": 4}}, {"name": "bein", "from": [0, 0, -2], "to": [4, 12, 2]}]}',false],['fertig','{"satz":"Die Figur steht","stand":"erledigt"}',false]);stop='tool_use';opt={slow:8};break;
  case'doppelt':blocks=tools(['add_cubes','{"cubes": [{"name": "a", "position": [0, 0, 0], "size": [1, 1, 1]}], "new_model": false}',false]);stop='tool_use';break;
  case'schleife':log.push(all.includes('Schon 2-mal gescheitert')?'Hinweis kam':'noch einmal');blocks=tools(['add_cubes','{"new_model": true, "cubes": [{"name": "kopf"}]}',false]);stop='tool_use';break;
  default:blocks=text('?')}
 else if(scene==='voraus'){blocks=all.includes('Erfahrung')&&!all.includes('Blau, Rot')?null:tools(['click_on','{"name":"Blau","schluss":"Tabelle ist blau"}',false]);if(!blocks)return bad('Knöpfe fehlen');stop='tool_use';if(all.includes('nicht zu sehen'))blocks=tools(['fertig','{"satz":"Anders gelöst","stand":"erledigt"}',false])}
 else if(scene==='app'){blocks=tools(['left_click','{"coordinate":[600,500]}'],['fertig','{"satz":"Pages ist bereit"}',false]);stop='tool_use'}
 else if(scene==='dialog'||scene==='punkte'){blocks=tools(['fertig','{"satz":"Jetzt aber","stand":"erledigt"}',false]);stop='tool_use'}
 else if(scene==='schluss'){if(!all.includes('sichtbar nichts verändert'))return bad('Hinweis fehlt');blocks=tools(['fertig','{"satz":"Jetzt aber","stand":"erledigt"}',false]);stop='tool_use'}
 else if(scene==='frage'){if(!all.includes('Nicht zurückfragen'))return bad('kein Anstoß');blocks=tools(['key','{"text":"cmd+n"}'],['fertig','{"satz":"Dokument ist da","stand":"erledigt"}',false]);stop='tool_use'}
 else if(scene==='schleife'){if(!all.includes('So muss er aussehen'))return bad('Fehler ohne Muster');log.push('noch einmal');blocks=tools(['add_cubes','{"new_model": true, "cubes": [{"name": "kopf"}]}',false]);stop='tool_use'}
 else if(scene==='doppelt'){blocks=all.includes('stehen schon')?tools(['fertig','{"satz":"Steht","stand":"erledigt"}',false]):tools(['add_cubes','{"cubes": [{"name": "a", "position": [0, 0, 0], "size": [1, 1, 1]}], "new_model": false}',false]);stop='tool_use'}
 else if(scene==='laden'){if(!all.includes('leer und lädt'))return bad('Hinweis aufs Laden fehlt');blocks=tools(['click_on','{"name":"Start"}',false],['fertig','{"satz":"Läuft","stand":"erledigt"}',false]);stop='tool_use'}
 else if(scene==='stur'){blocks=tools(['fertig','{"satz":"Das geht nicht","stand":"geht_nicht"}',false]);stop='tool_use'}
 else blocks=text(scene==='weg'?'Wieder da':'Erledigt');
 if(res.destroyed)return;
 const r=await reply(res,blocks,stop,{...opt,model:b.model});if(!r)return;
 msgs.set(r.id,{scene,conv:[...conv,{role:'assistant',content:r.all.map(({raw,...c})=>raw?{...c,input:JSON.parse(raw)}:c)}]});
 fs.writeFileSync(process.argv[2],log.join('\n'));
})}).listen(47811,'127.0.0.1');
