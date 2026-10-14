const { spawn } = require('child_process');
const fs=require('fs'), path=require('path');
const CHROME='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const port=9200+Math.floor(Math.random()*400);
const prof=path.join(__dirname,'.browser','sc-'+port);
fs.mkdirSync(prof,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const c=spawn(CHROME,['--headless=new','--no-sandbox','--disable-gpu','--disable-crash-reporter','--disable-breakpad','--no-first-run','--no-proxy-server','--proxy-bypass-list=*','--user-data-dir='+prof,'--remote-debugging-port='+port,'--window-size=1440,1200','about:blank'],{stdio:['ignore','ignore','pipe']});
c.stderr.on('data',()=>{});
(async()=>{
  let ws;
  for(let i=0;i<70;i++){try{const l=await (await fetch('http://127.0.0.1:'+port+'/json/list')).json();const pg=l.find(t=>t.type==='page'&&t.webSocketDebuggerUrl);if(pg){ws=pg.webSocketDebuggerUrl;break;}}catch(e){}await sleep(300);}
  const s=new WebSocket(ws); await new Promise(r=>s.addEventListener('open',r));
  let id=0; const pend=new Map(); const errs=[];
  s.addEventListener('message',ev=>{const m=JSON.parse(ev.data); if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id);} else if(m.method==='Log.entryAdded'&&m.params.entry.level==='error')errs.push(m.params.entry.text);});
  const send=(m,p={})=>Promise.race([new Promise(r=>{const i=++id;pend.set(i,r);s.send(JSON.stringify({id:i,method:m,params:p}))}),new Promise(r=>setTimeout(()=>r({T:'t'}),9000))]);
  const val=async e=>{const r=await send('Runtime.evaluate',{expression:`(function(){try{return ${e}}catch(err){return 'ERR:'+err.message}})()`,returnByValue:true}); return (r&&r.result&&r.result.result)?r.result.result.value:null;};
  await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
  await send('Page.navigate',{url:'http://127.0.0.1:3002/sandbox?e=SBX-WELL-INTEGRITY-SEN'}); await sleep(3200);
  console.log('before       :', await val(`document.querySelector('.readiness-value').textContent.trim()`));
  console.log('metric name  :', await val(`document.querySelector('.wb-metric').getAttribute('data-metric')`));
  console.log('reading attr :', await val(`document.querySelector('[data-reading]').getAttribute('data-reading')`));
  console.log('input value  :', await val(`document.querySelector('[data-reading]').value`));
  console.log('listener test:', await val(`(function(){
    window.__fired=0;
    document.addEventListener('input',function(){window.__fired++;});
    var i=document.querySelector('[data-reading]');
    i.value='3 days';
    i.dispatchEvent(new Event('input',{bubbles:true}));
    window.__calls=[];
    var origUpd = window.SPARKLAB_SANDBOX_PILOT.update;
    window.SPARKLAB_SANDBOX_PILOT.update = function(code,patch){ window.__calls.push({code:code,patch:JSON.stringify(patch)}); return origUpd(code,patch); };
    var origVal = window.SPARKLAB_SANDBOX_PILOT.validate;
    window.SPARKLAB_SANDBOX_PILOT.validate = function(exp){ window.__calls.push({validated:exp.code, readings:JSON.stringify(exp.readings)}); return origVal(exp); };
    try { i.dispatchEvent(new Event('input',{bubbles:true})); } catch(err) { return 'THREW: '+err.message; }
    return JSON.stringify(window.__calls);
  })()`));
  await sleep(700);
  console.log('after typing :', await val(`document.querySelector('.readiness-value').textContent.trim()`));
  console.log('state reading:', await val(`JSON.stringify((window.SPARKLAB_SANDBOX_PILOT.bySlugOrCode('SBX-WELL-INTEGRITY-SEN')||{}).readings)`));
  console.log('progress     :', await val(`JSON.stringify(window.SPARKLAB_SANDBOX_PILOT.metricVerdict({name:'C',baseline:'14 days',target:'3 days'},'3 days'))`));
  console.log('wbName       :', await val(`document.getElementById('wb-name').textContent`));
  console.log('wbMetrics    :', await val(`document.querySelectorAll('.wb-metric').length`));
  console.log('readInputs   :', await val(`document.querySelectorAll('[data-reading]').length`));
  console.log('outcome      :', await val(`document.querySelector('.readiness-value').textContent.trim()`));
  console.log('dims         :', await val(`document.querySelectorAll('.assessment-row').length`));
  console.log('actions      :', await val(`JSON.stringify(Array.from(document.querySelectorAll('.wb-actions button')).map(function(b){return b.textContent.trim();}))`));
  console.log('filters      :', await val(`document.querySelectorAll('#outcome-filters .sbx-chip').length`));
  console.log('cards        :', await val(`document.querySelectorAll('#experiment-grid .experiment-card').length`));
  console.log('outcomes     :', await val(`JSON.stringify(Array.from(document.querySelectorAll('.exp-outcome')).map(function(o){return o.textContent.trim();}))`));
  console.log('exampleNote  :', await val(`document.getElementById('example-note').textContent.slice(0,70)`));
  console.log('metricBars   :', await val(`document.querySelectorAll('.exp-bar-fill').length`));
  console.log('console errs :', JSON.stringify(errs.slice(0,3)));
  c.kill('SIGKILL'); try{fs.rmSync(prof,{recursive:true,force:true,maxRetries:5,retryDelay:150});}catch(e){}
  process.exit(0);
})().catch(e=>{console.error('FAIL',e.message);process.exit(1);});
