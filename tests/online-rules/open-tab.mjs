import { createRequire } from 'node:module'; import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const require = createRequire('/tmp/emu/'); const { chromium } = createRequire('/')('playwright');
const NS='demo-omok-default-rtdb', DB='http://127.0.0.1:9000', OLD='/tmp/emu/old', NEW=new URL('../..',import.meta.url).pathname.replace(/\/$/,'');
let root=OLD; const T={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png'};
http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,b)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});r.end(b)})}).listen(8777);
const adm=async(p,o={})=>(await fetch(`${DB}/${p}.json?ns=${NS}`,{...o,headers:{Authorization:'Bearer owner'}})).json();
const rules=async f=>console.log('규칙',path.basename(f),JSON.stringify(await adm('.settings/rules',{method:'PUT',body:fs.readFileSync(f)})));
const as=async(tok,p,m='GET',b)=>{const r=await fetch(`${DB}/${p}.json?ns=${NS}&auth=${tok}`,{method:m,body:b===undefined?undefined:JSON.stringify(b)});return r.status};
const anon=async()=>{const r=await(await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key',{method:'POST',headers:{'content-type':'application/json'},body:'{"returnSecureToken":true}'})).json();return{tok:r.idToken,uid:r.localId}};
let bad=0; const ok=(n,c,x='')=>{console.log(c?'통과':'실패',n,c?'':x); if(!c)bad++}; const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,ms=9000)=>{const t=Date.now();let v;while(Date.now()-t<ms){try{v=await f();if(v)return v}catch(e){v=e.message}await wait(200)}return false};
await until(()=>fetch(DB+'/.json?ns='+NS,{headers:{Authorization:'Bearer owner'}}).then(r=>r.ok),40000);
await rules('/tmp/emu/old.rules.json'); await adm('',{method:'PUT',body:'null'}); await fetch('http://127.0.0.1:9099/emulator/v1/projects/demo-omok/accounts',{method:'DELETE',headers:{Authorization:'Bearer owner'}});
const br=await chromium.launch(); const F='fam/omok-all/';
const dev=async()=>{const c=await br.newContext({viewport:{width:900,height:700},serviceWorkers:'block'});const p=await c.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(e.message));p.on('console',m=>{if(/warn|error/.test(m.type()))p.errs.push(m.text().slice(0,160))});return p};
const open=async p=>{await p.goto('about:blank');await p.goto('http://127.0.0.1:8777/?emu=127.0.0.1');await p.waitForFunction(()=>window.localStorage.getItem('omok-byeolbit-v1'))};
const st=p=>p.evaluate(async()=>{const s=(await import('/js/store.js'));const y=(await import('/js/sync.js')).sync;const o=(await import('/js/online.js')).online;const p=s.P();return{pid:p?.pid,sk:p?.sk,xp:p?.xp,n:Object.keys(s.S.profiles).length,out:(s.S.outbox||[]).length,sync:y.state,on:o.state,mem:o.list().map(m=>m.pid)}});
const mk=p=>p.evaluate(async()=>{const s=await import('/js/store.js');if(!s.P()){s.newProfile('시험','🐰');}}).then(()=>open(p));
const bump=(p,x)=>p.evaluate(async x=>{const s=await import('/js/store.js');s.P().xp=x;s.save()},x);
const cloudXp=async pid=>JSON.parse((await adm(F+'profiles/'+pid)).d).xp;
const log=p=>p.evaluate(async()=>{(await import('/js/sync.js')).logGame((await import('/js/store.js')).P(),{mode:'ai',res:'win'})});
const acct=(p,id)=>p.evaluate(async id=>{const s=await import('/js/store.js'),y=await import('/js/sync.js'),a=await import('/js/account.js');if(y.saveNow)await y.saveNow(s.P());await a.createAccount(id,'1234',s.P(),s.S.familyCode);s.P().account={id};s.save()},id);
const loginUI=async(p,id)=>p.evaluate(async id=>{const a=await import('/js/account.js');const r=await a.login(id,'1234','omok-all');return{pid:r.pid,xp:JSON.parse(r.data||'{}').xp}},id);

root=NEW;const A=await dev(),B=await dev();for(const p of[A,B]){await open(p);await mk(p)}const a=await st(A),b=await st(B);await bump(A,1);await until(async()=>await cloudXp(a.pid)===1&&(await st(B)).mem.includes(a.pid));
await rules(NEW+'/firebase/database.rules.json');await log(A);await wait(68000);await bump(A,2);await log(A);
ok('켜 둔 채 규칙이 바뀌어도 저장',await until(async()=>await cloudXp(a.pid)===2),A.errs+'');ok('그사이 대국 기록도 남아 올라감',await until(async()=>Object.keys(await adm(F+'games/'+a.pid)||{}).length===2),JSON.stringify(await st(A)));
await B.evaluate(async pid=>{(await import('/js/online.js')).online.invite(pid,'friendly',30)},a.pid);ok('신청도 다시 도착',await until(()=>A.evaluate(()=>!!document.querySelector('[data-v="yes"]'))),A.errs+'');
await br.close();process.exit(bad?1:0)