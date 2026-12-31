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
// 1. 옛 게임 + 옛 규칙
const L=await dev(),X=await dev(),Z=await dev(); for(const p of[L,X,Z]){await open(p);await mk(p)}
const l=await st(L),x=await st(X),z=await st(Z); await bump(L,11);await bump(X,22);await bump(Z,33); await acct(X,'xacc');
ok('옛 게임 기록이 옛 규칙에 올라감',await until(async()=>await cloudXp(l.pid)===11&&await cloudXp(x.pid)===22&&await cloudXp(z.pid)===33));
const a0=await anon(); ok('옛 규칙에서는 남이 기록을 읽음(문제 재현)',await as(a0.tok,F+'profiles/'+l.pid)===200); ok('옛 규칙에서는 남이 기록을 덮어씀(문제 재현)',await as(a0.tok,F+'profiles/'+z.pid+'/upd','PUT',1)===200);
await bump(Z,34); await wait(2500);
// 2. 새 게임 + 옛 규칙
root=NEW; const N=await dev(); await open(N); await mk(N); await open(L); const n=await st(N);
await bump(N,44); await log(N); await bump(L,12); await log(L);
ok('새 게임이 옛 규칙에서도 저장',await until(async()=>await cloudXp(n.pid)===44&&await cloudXp(l.pid)===12&&Object.keys(await adm(F+'games/'+l.pid)||{}).length===1));
ok('새 게임 접속 목록(옛 규칙)',await until(async()=>(await st(N)).mem.includes(l.pid)));
// 3. 새 규칙. X, Z는 아직 옛 게임만 해 본 기기
await rules(NEW+'/firebase/database.rules.json');
for(const p of[L,X,N])await open(p);
await bump(L,13);await log(L);await bump(X,23);await log(X);await bump(N,45);
ok('비밀 글자가 있는 기기 저장',await until(async()=>await cloudXp(l.pid)===13&&Object.keys(await adm(F+'games/'+l.pid)).length===2),JSON.stringify([await st(L),L.errs]));
ok('옛 게임에서 만든 아이디 저장',await until(async()=>await cloudXp(x.pid)===23&&Object.keys(await adm(F+'games/'+x.pid)||{}).length===1),X.errs+'');
ok('바뀐 뒤 새 게임 계속',await until(async()=>await cloudXp(n.pid)===45),N.errs+'');
await open(Z);await bump(Z,35); ok('아이디 없는 옛 기기가 바뀐 뒤 처음 와도 이어짐(만든 시각)',await until(async()=>await cloudXp(z.pid)===35),JSON.stringify([await st(Z),Z.errs]));
// 새 사람, 새 아이디, 다른 기기 로그인
const M=await dev();await open(M);await mk(M);const m=await st(M);await bump(M,55);await M.evaluate(()=>0);
await until(async()=>await cloudXp(m.pid)===55);
await M.evaluate(async()=>{const b=document.createElement('i')});
await acct(M,'macc').then(()=>ok('새 규칙에서 아이디 만들기',true),e=>ok('새 규칙에서 아이디 만들기',false,e.message)); await open(M);await bump(M,56);
ok('아이디 만든 뒤 저장',await until(async()=>await cloudXp(m.pid)===56),M.errs+'');
for(const[id,pid,v]of[['macc',m.pid,56],['xacc',x.pid,23]]){const D=await dev();await open(D);await mk(D);const r=await loginUI(D,id).catch(e=>({e:e.message}));ok('다른 기기에서 '+id+' 로그인',r.pid===pid&&r.xp===v,JSON.stringify(r));await D.context().close()}
// 한 기기에 두 사람, 로그인은 하나
await L.evaluate(async()=>{const s=await import('/js/store.js');s.newProfile('둘째','🐻');s.P().xp=66;s.save()});await wait(1500);const l2=await st(L);await acct(L,'lacc');await open(L);
await L.evaluate(async([a,b])=>{const s=await import('/js/store.js');s.S.profiles[a].xp=14;s.S.profiles[b].xp=67;s.save()},[l.pid,l2.pid]);
ok('한 기기 두 사람 모두 저장',await until(async()=>await cloudXp(l.pid)===14&&await cloudXp(l2.pid)===67),L.errs+'');
// 신청 → 대국
await until(async()=>(await st(N)).mem.includes(m.pid));
await N.evaluate(async pid=>{(await import('/js/online.js')).online.invite(pid,'friendly',30)},m.pid);
ok('신청이 도착',await until(()=>M.evaluate(()=>[...document.querySelectorAll('[data-v="yes"]')].length>0)),M.errs+'');
await M.locator('[data-v="yes"]').first().click().catch(()=>{});
const g=p=>p.evaluate(async()=>{const o=(await import('/js/online.js')).online;return o.game&&{gid:o.game.gid,c:o.game.myColor,seen:o.seen.size}});
ok('대국 시작',await until(async()=>(await g(N))?.gid&&(await g(N)).gid===(await g(M))?.gid),N.errs+'|'+M.errs);
await N.evaluate(async()=>{(await import('/js/online.js')).online.send({t:'ping'})});ok('대국 글이 건너감',await until(async()=>(await g(M)).seen>0));
// 남이 해 보는 것
const b=await anon(),e=await anon(),pid=l.pid,G=(await g(N)).gid;
const deny=async(nm,...a)=>{const s=await as(...a);ok('막음: '+nm,s===401||s===403,s)}, allow=async(nm,...a)=>{const s=await as(...a);ok('됨: '+nm,s===200,s)};
await deny('방 전체 읽기',b.tok,F.slice(0,-1));await deny('기록 목록',b.tok,F+'profiles');await deny('남의 기록 읽기',b.tok,F+'profiles/'+pid);await deny('남의 기록 덮어쓰기',b.tok,F+'profiles/'+pid,'PUT',{d:'{}',upd:9e15});await deny('남의 기록 지우기',b.tok,F+'profiles/'+pid,'DELETE');
await deny('남의 대국 기록 읽기',b.tok,F+'games/'+pid);await deny('남의 대국 기록 지우기',b.tok,F+'games/'+pid,'DELETE');await deny('남의 대국 기록 넣기',b.tok,F+`games/${pid}/zz`,'PUT',{t:1,mode:'ai',res:'win'});
await deny('남의 카드 바꾸기',b.tok,F+'card/'+pid,'PUT',{name:'x',ts:1});await deny('남의 접속 표시',b.tok,F+'on/'+pid,'PUT',{s:'x',ts:1});await deny('남의 편지함 읽기',b.tok,F+'in/'+pid);
for(const[k,v]of[['아무 글',' x'],['따옴표','"'],['빈 비밀','"sk":"'],['틀린 비밀','"sk":"'+'a'.repeat(24)+'"'],['만든 시각(비밀이 이미 있을 때)','"created":'+JSON.parse((await adm(F+'profiles/'+pid)).d).created]])await deny('주인인 척: '+k,b.tok,F+`mem/${pid}/${b.uid}`,'PUT',v);
await deny('남의 로그인으로 주인 적기',b.tok,F+`mem/${pid}/${e.uid}`,'PUT','"');await deny('주인 표 읽기',b.tok,F+'mem/'+pid);
await deny('아이디 기록에 남의 프로필 달기',b.tok,'users/'+b.uid,'PUT',{id:'evil',fam:'omok-all',pid});await deny('로그인 없이 카드',"",F+'card');
await allow('대전실 카드 목록',b.tok,F+'card');await allow('신청 넣기',b.tok,F+`in/${pid}/kk`,'PUT',{t:'inv',ts:1});
await deny('지운 프로필 가로채기 전 덮기',b.tok,F+`profiles/newpid12`,'PUT',{d:'{}',upd:1});await allow('새 프로필 주인 되기',b.tok,F+`mem/newpid12/${b.uid}`,'PUT','"x"');await deny('두 번째 사람은 못 됨',e.tok,F+`mem/newpid12/${e.uid}`,'PUT','"x"');
// 옛 게임이 켜진 채 남은 기기
root=OLD;await open(Z);await bump(Z,36);await wait(2500);root=NEW;await open(Z);ok('옛 게임으로 하던 것도 새 게임을 열면 올라감',await until(async()=>await cloudXp(z.pid)===36),Z.errs+'');
await Z.evaluate(async()=>{const s=await import('/js/store.js');await(await import('/js/sync.js')).deleteRemote(s.P().pid)});ok('온라인 기록 지우기',await adm(F+'profiles/'+z.pid)===null&&await adm(F+'card/'+z.pid)===null);
console.log('쪽 오류:',JSON.stringify([...new Set([L,X,Z,N,M].flatMap(p=>p.errs))].filter(s=>!/ERR_|Failed to load/.test(s)).slice(0,12),null,1)); console.log('실패',bad); await br.close(); process.exit(bad?1:0);
