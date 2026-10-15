const { spawn } = require('child_process');
const os=require('os'), path=require('path');
const fs=require('fs');
const results=[];
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const OUT='/Users/WTang4/Documents/deepseek-harness/default-workspace/spark-lab/design/shots';
const port=9950, prof=fs.mkdtempSync('/tmp/vf-');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const c=spawn(CHROME,['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter','--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*','--user-data-dir='+prof,'--remote-debugging-port='+port,'--window-size=1440,1900','about:blank'],{stdio:['ignore','ignore','pipe']});
c.stderr.on('data',()=>{});
const TEXT='Visitors, customers, executives and academic guests receive inconsistent experiences when visiting the Chengdu Well Construction base.\n\nThe quality of the tour depends heavily on the knowledge, presentation skills and language ability of the individual guide. As a result, the same facilities, technologies and capabilities may be explained differently from one visit to another.\n\nThe base already has multiple televisions, Teams room displays, digital signage systems and visitor headset equipment, but these assets are not connected into a unified experience.\n\nThe opportunity is to create a standardized digital guided experience that provides the same professional, high-quality introduction to all visitors.\n\nThe experience should combine videos, digital displays, guided content, audio narration and interactive elements to explain our technologies, engineering capabilities, laboratories, workshops and innovation initiatives.\n\nThe long-term vision is to create a museum-style industrial experience where visitors can understand Well Construction technologies through structured storytelling rather than relying solely on individual presenters.\n\nThe solution may also create reusable content that can be deployed across multiple locations and support future AI-enabled visitor experiences.';
let SRV=null, DD=null;
(async()=>{
  /* self-contained: own server, own data directory */
  DD=fs.mkdtempSync(path.join(os.tmpdir(),'sparklab-intake-'));
  const p=9300+Math.floor(Math.random()*80);
  SRV=spawn(process.execPath,[path.join(__dirname,'..','server.js')],
    {env:Object.assign({},process.env,{PORT:String(p),HOST:'127.0.0.1',SPARKLAB_DATA_DIR:DD}),
     stdio:['ignore','ignore','pipe']});
  SRV.stderr.on('data',()=>{});
  let up=false;
  for(let i=0;i<40&&!up;i++){try{const r=await fetch('http://127.0.0.1:'+p+'/health');if(r.ok)up=true;}catch(e){await sleep(250);}}
  const BASE='http://127.0.0.1:'+p;
  let ws;
  for(let i=0;i<60;i++){try{const l=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();const pg=l.find(t=>t.type==='page'&&t.webSocketDebuggerUrl);if(pg){ws=pg.webSocketDebuggerUrl;break;}}catch(e){}await sleep(300);}
  const s=new WebSocket(ws); await new Promise(r=>s.addEventListener('open',r));
  let id=0; const pend=new Map(); const errs=[];
  s.addEventListener('message',ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);} else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errs.push(m.params.entry.text);});
  const send=(m,p={})=>Promise.race([new Promise(r=>{const i=++id;pend.set(i,r);s.send(JSON.stringify({id:i,method:m,params:p}))}),new Promise(r=>setTimeout(()=>r({T:'t'}),9000))]);
  const val=async e=>{const r=await send('Runtime.evaluate',{expression:'(function(){try{return '+e+'}catch(err){return "ERR:"+err.message}})()',returnByValue:true}); return (r&&r.result&&r.result.result)?r.result.result.value:null;};
  const shot=async f=>{const r=await send('Page.captureScreenshot',{format:'png'});const d=r&&r.result&&r.result.data;if(d)fs.writeFileSync(OUT+'/'+f,Buffer.from(d,'base64'));console.log(d?'  saved '+f:'  FAILED '+f);};
  const R=[]; const chk=(n,p,d)=>R.push({n,p,d});
  const base='http://127.0.0.1:3002';
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:BASE+'/'}); await sleep(3000);

  // open the intake and submit the visitor description
  const opened = await val("(function(){var b=document.querySelector('[data-action=\"submit-idea\"]');if(!b)return 'NO TRIGGER';b.click();return 'clicked';})()");
  console.log('  open intake:', opened);
  await sleep(1200);
  const filled = await val("(function(){var t=document.getElementById('idea-text');if(!t)return 'NO TEXTAREA';t.value="+JSON.stringify(TEXT)+";t.dispatchEvent(new Event('input',{bubbles:true}));return 'filled '+t.value.length;})()");
  console.log('  fill:', filled);
  await sleep(500);
  await val("(function(){var b=document.getElementById('foundry-generate');if(!b)return 'NO GENERATE';b.click();return 'gen';})()");
  await sleep(4500);

  const title = await val("(function(){var e=document.getElementById('foundry-record-title');return e?e.textContent:null;})()");
  chk('the visitor idea is titled for the guided experience', /guided experience/i.test(title||''), title);
  const code = await val("(function(){var e=document.getElementById('foundry-record-code');return e?e.textContent:null;})()");
  chk('the record code uses the new WEC-CHG format', /SLB-WEC-CHG-\d{4}-\d{4}/.test(code||''), code);
  chk('the title has an edit affordance', await val("!!document.querySelector('[data-action=\"edit-record-title\"]')")===true);

  // ---- BUG: opening a dropdown and picking the same value must not say "corrected"
  const beforeCorr = await val("document.querySelectorAll('.is-corrected').length");
  await val("(function(){var b=document.querySelector('[data-action=\"pick\"][data-field=\"strategic_alignment\"]');if(b){b.click();return 1;}return 0;})()");
  await sleep(500);
  const marked = await val("(function(){var b=document.querySelector('[data-action=\"pick\"][data-field=\"strategic_alignment\"]');var cur=document.querySelector('[data-value]');var same=b?b.getAttribute('data-value'):null;var opts=document.querySelectorAll('.foundry-picker[data-picker=\"strategic_alignment\"] [data-action=\"choose\"]');var tgt=null;for(var i=0;i<opts.length;i++){if(opts[i].classList.contains('is-current')){tgt=opts[i];break;}}if(!tgt)return 'NO CURRENT MARKER';var v=tgt.getAttribute('data-value');tgt.click();return v;})()");
  await sleep(900);
  const afterCorr = await val("document.querySelectorAll('.is-corrected').length");
  chk('re-selecting the value a field already holds does not mark it corrected',
    afterCorr === beforeCorr, 'before='+beforeCorr+' after='+afterCorr+' picked='+marked);

  // ---- title edit
  await val("(function(){document.querySelector('[data-action=\"edit-record-title\"]').click();return 1;})()");
  await sleep(500);
  chk('clicking Edit title opens an input', await val("!!document.getElementById('foundry-title-input')")===true);
  await val("(function(){var i=document.getElementById('foundry-title-input');i.value='Digital guided visitor experience for the Chengdu base';var b=document.querySelector('[data-action=\"edit-record-title\"][data-editing=\"1\"]');b.click();return 1;})()");
  await sleep(1200);
  chk('the corrected title is saved and displayed',
    /Digital guided visitor experience/.test(await val("document.getElementById('foundry-record-title').textContent")||''),
    await val("document.getElementById('foundry-record-title').textContent"));
  await shot('fix-brief-title.png');

  // ---- the bottom "Back to brief" in the six-pager
  await val("(function(){var b=document.querySelector('[data-action=\"detailed-brief\"]');if(!b)return 'NO DETAILED';b.click();return 'ok';})()");
  await sleep(2500);
  const actions = await val("(function(){var a=document.querySelectorAll('#foundry-sixpager .foundry-actions button, #foundry-sixpager ~ * .foundry-actions button');var o=[];for(var i=0;i<a.length;i++){o.push(a[i].getAttribute('data-action'));}return o.join(',');})()");
  chk('the six-pager has a Back to brief at the bottom', /back-to-brief/.test(actions||''), actions);
  chk('the six-pager no longer has a Close at the bottom', !/close-modal/.test(actions||''), actions);
  await shot('fix-sixpager.png');

  chk('no console errors', errs.length===0, errs.slice(0,2).join(' ; '));
  c.kill('SIGKILL'); if(SRV)SRV.kill('SIGKILL');
  try{fs.rmSync(prof,{recursive:true,force:true});}catch(e){}
  try{if(DD)fs.rmSync(DD,{recursive:true,force:true});}catch(e){}
  const failed=R.filter(r=>!r.p);
  console.log('\nSpark Lab — Intake corrections verification\n'+'─'.repeat(64));
  R.forEach(r=>console.log(`${r.p?' P':' F'}  ${r.n}${r.p||!r.d?'':'  → '+String(r.d).slice(0,175)}`));
  console.log('─'.repeat(64));
  console.log(`${R.length-failed.length}/${R.length} checks passed\n`);
  process.exit(failed.length?1:0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(2);});
