// Nachgespielter Claude für die Tempo-Messung (--selftest echtzeit). Antwortet nach 650 ms, so wie Haiku gemessen,
// mit einem Klick, dessen Name genau das ist, was er verstanden hat. Nur auf 127.0.0.1.
const http=require('http');let n=0,all=0,stop=0;const busy=new Set();const T=+(process.argv[2]||650);
http.createServer((q,res)=>{let d='';q.on('data',x=>d+=x);q.on('end',async()=>{
 if(q.url==='/v1/models')return res.end('{"data":[]}');
 if(q.url==='/zahl'){const r=JSON.stringify({all,stop});all=stop=0;return res.end(r)}
 const b=JSON.parse(d);if(b.max_tokens===0)return res.end('{"content":[]}');
 all++;let open=true;res.on('close',()=>{if(open)stop++;open=false});
 const t=JSON.stringify(b.messages.at(-1).content.filter(c=>c.type==='text').map(c=>c.text));
 const m=[...t.matchAll(/(?:sagt mittendrin|weitergesprochen|sagt gerade|Nutzer sagt)[^:]*: (.*?)(?:\\n|"[,\]])/g)].at(-1);
 const said=(m?m[1]:'Ergebnis').slice(0,120);
 await new Promise(r=>setTimeout(r,T));if(!open)return;
 const s=o=>res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`),id=++n;
 res.writeHead(200,{'content-type':'text/event-stream'});
 s({type:'message_start',message:{id:'msg_'+id,model:'claude-haiku-5-5',usage:{input_tokens:10}}});
 if(said.startsWith('Dauerauftrag')||said==='Ergebnis'&&busy.has(b.thread?.previous_message_id)){busy.add('msg_'+id);
  for(let i=0;i<8;i++){s({type:'content_block_start',index:i,content_block:{type:'tool_use',id:`toolu_${id}_${i}`,name:'click_on',input:{}}});s({type:'content_block_delta',index:i,delta:{type:'input_json_delta',partial_json:JSON.stringify({name:`Arbeit ${id}.${i}`})}});s({type:'content_block_stop',index:i});}
  s({type:'message_delta',delta:{stop_reason:'tool_use'},usage:{output_tokens:5}});s({type:'message_stop'});open=false;return res.end();}
 s({type:'content_block_start',index:0,content_block:{type:'tool_use',id:'toolu_'+id,name:'click_on',input:{}}});
 s({type:'content_block_delta',index:0,delta:{type:'input_json_delta',partial_json:JSON.stringify({name:said,schluss:'Fertig'})}});
 s({type:'content_block_stop',index:0});s({type:'message_delta',delta:{stop_reason:'tool_use'},usage:{output_tokens:5}});s({type:'message_stop'});open=false;res.end();
})}).listen(47812,'127.0.0.1');
