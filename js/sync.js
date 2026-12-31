// 아이들 기록을 파이어베이스에 저장하고, 다른 기기와 맞춘다. 모두 한 방(fam/<ROOM>/)에 둔다.
//   fam/<방>/profiles/<pid>  { d: 프로필 전체(JSON 글자), upd: 마지막 저장 시각, name, avatar, level }
//   fam/<방>/games/<pid>/<키> 한 판 기록 (덧붙이기만 가능)
// 인터넷이 없을 때는 이 기기에 모아 뒀다가 연결되면 올린다.
import { cloudReady, famRef, onConn, joinProfile } from './cloud.js';
import { S, save, onSave, migrate } from './store.js';

const rid = (n = 6) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const sent = {};        // pid → 마지막으로 서버와 맞춘 JSON
let fam = null, offs = [], timer = null, flushing = false, primed = false;

export const sync = {
  state: 'off', remote: {}, h: {}, lastOk: 0,
  on(ev, fn) { (this.h[ev] = this.h[ev] || []).push(fn); return () => { this.h[ev] = this.h[ev].filter(f => f !== fn); }; },
  emit(ev, ...a) { for (const f of this.h[ev] || []) try { f(...a); } catch (e) { console.error(e); } },
};
const setState = s => { sync.state = s; sync.emit('state', s); };

// 프로필 내용이 바뀌면 같은 객체를 그대로 고친다(게임 중인 화면이 들고 있는 참조가 끊기지 않게)
function replaceInPlace(target, src) { for (const k of Object.keys(target)) delete target[k]; Object.assign(target, src); }
const bodyOf = p => JSON.stringify(p);

export async function startSync() {
  const code = S.familyCode;
  if (!code) { stopSync(); return; }
  if (fam === code && offs.length) return;
  stopSync(); fam = code;
  setState('connecting');
  let c;
  try { c = await cloudReady(); } catch (e) { setState('error'); setTimeout(() => { if (fam === code && !offs.length) { fam = null; startSync(); } }, 20000); return; }
  if (fam !== code) return;
  lib = c.lib;
  offs.push(onConn(ok => { setState(ok ? 'on' : 'offline'); if (ok) { schedule(300); flushGames(); } }));
  // 처음 한 번: 서버 기록과 먼저 맞춘 다음, 서버에 없거나 더 새로운 이 기기 프로필만 올린다
  await watchLocal();
  migrateOld();
}
// 서버에서 받은 내 프로필 기록
function got(s) {
  const pid = s.key, v = s.val();
  if (!v || typeof v.d !== 'string') { delete sync.remote[pid]; return; }
  let p; try { p = JSON.parse(v.d); } catch (e) { return; }
  if (!p || p.pid !== pid) return;
  sync.remote[pid] = { pid, upd: v.upd, data: v.d, name: p.name, avatar: p.avatar, photo: p.showPhoto !== false ? p.photo : null, level: p.level, rating: p.rating, days: p.days?.length || 0 };
  const local = S.profiles[pid];
  if (local && (v.upd || 0) > (local.upd || 0) && v.d !== sent[pid]) {
    // 다른 기기에서 더 나중에 저장한 기록 → 이 기기에 반영
    const sk = local.sk;
    replaceInPlace(local, migrate(p)); local.upd = v.upd;
    sent[pid] = bodyOf(local);
    if (!local.sk && sk) local.sk = sk;
    try { localStorage.setItem('omok-byeolbit-v1', JSON.stringify(S)); } catch (e) {}
    sync.emit('pulled', pid);
  } else if (local && (v.upd || 0) === (local.upd || 0)) sent[pid] = v.d; // 맞추기 전에 이 기기에서 바뀐 것(비밀 글자 포함)이 있으면 올린다
  sync.emit('remote');
}
// 이 기기에 있는 프로필만 서버에서 지켜본다(다른 사람 기록은 받지 않음)
const watched = new Map(), watching = new Set();
let lib = null;
async function watchLocal() {
  if (!fam || !lib) return;
  const L = lib, code = fam, R = p => famRef(code, p);
  for (const [pid, off] of watched) if (!S.profiles[pid]) { try { off(); } catch (e) {} watched.delete(pid); delete sync.remote[pid]; }
  const fresh = Object.keys(S.profiles).filter(pid => !watched.has(pid) && !watching.has(pid));
  fresh.forEach(pid => watching.add(pid));
  await Promise.all(fresh.map(pid => joinProfile(code, S.profiles[pid]).then(() => L.get(R('profiles/' + pid)).then(got)).catch(() => {})));
  for (const pid of fresh) {
    watching.delete(pid);
    if (fam === code && S.profiles[pid] && !watched.has(pid)) watched.set(pid, L.onValue(R('profiles/' + pid), got, () => { watched.delete(pid); setTimeout(watchLocal, 61000); })); // 끊기면 주인 확인부터 다시
  }
  if (fam !== code) return;
  if (!primed) { primed = true; flushGames(); }
  schedule(50);
}
// 예전 가족 코드 폴더에 있던 이 기기 프로필의 대국 기록을 한 방으로 한 번 옮긴다
async function migrateOld() {
  const old = S.oldFam, code = fam, L = lib;
  if (!old || !code || !L || old === code) return;
  try {
    for (const pid of Object.keys(S.profiles)) {
      await joinProfile(old, S.profiles[pid]);
      const snap = await L.get(L.query(famRef(old, 'games/' + pid), L.limitToLast(300)));
      const items = []; snap.forEach(g => { items.push([g.key, g.val()]); });
      await Promise.all(items.map(([k, v]) => L.set(famRef(code, `games/${pid}/${k}`), v).catch(() => {})));
    }
    if (fam === code) { delete S.oldFam; save(); }
  } catch (e) { console.warn('예전 기록 옮기기는 다음에 다시', e); }
}
export function stopSync() {
  for (const f of offs) try { f(); } catch (e) {}
  for (const off of watched.values()) try { off(); } catch (e) {}
  offs = []; watched.clear(); watching.clear(); fam = null; primed = false; sync.remote = {}; setState('off');
}

// 저장할 때마다(조금 모았다가) 바뀐 프로필만 올린다
function schedule(ms = 1200) { clearTimeout(timer); timer = setTimeout(pushProfiles, ms); }
export const pushSoon = () => schedule(100);
onSave(() => { if (fam) { schedule(); watchLocal(); } });

async function pushProfiles() {
  if (!fam || !offs.length || !primed) return;
  let c; try { c = await cloudReady(); } catch (e) { return; }
  const L = c.lib;
  for (const p of Object.values(S.profiles)) {
    const cur = bodyOf(p);
    if (sent[p.pid] === cur) continue;
    const r = sync.remote[p.pid];
    if (r && (r.upd || 0) > (p.upd || 0)) {
      // 서버 쪽이 더 새로움(다른 기기에서 저장) → 서버 기록을 따른다
      try { replaceInPlace(p, migrate(JSON.parse(r.data))); p.upd = r.upd; sent[p.pid] = bodyOf(p); sync.emit('pulled', p.pid); } catch (e) {}
      continue;
    }
    await joinProfile(fam, p);
    if (!fam) return;
    p.upd = Date.now();
    const d = bodyOf(p);
    sent[p.pid] = d;
    try { localStorage.setItem('omok-byeolbit-v1', JSON.stringify(S)); } catch (e) {}
    L.set(famRef(fam, 'profiles/' + p.pid), { d, upd: p.upd, name: p.name, avatar: p.avatar || '', level: p.level || 1 })
      .then(() => { sync.lastOk = Date.now(); sync.emit('saved', p.pid); })
      .catch(e => { console.warn('기록 저장 실패', e); delete sent[p.pid]; });
  }
}

// 지금 이 프로필을 서버에 올리고 끝날 때까지 기다린다(아이디를 만들기 바로 앞)
export async function saveNow(p) {
  const c = await cloudReady(), code = S.familyCode;
  const run = async () => {
    await joinProfile(code, p);
    p.upd = Date.now();
    const d = bodyOf(p);
    await c.lib.set(famRef(code, 'profiles/' + p.pid), { d, upd: p.upd, name: p.name, avatar: p.avatar || '', level: p.level || 1 });
    sent[p.pid] = d;
  };
  await Promise.race([run(), new Promise((_, no) => setTimeout(() => no(Object.assign(new Error('offline'), { code: 'auth/network-request-failed' })), 12000))]);
}

// ---- 한 판 기록
export function logGame(p, rec) {
  if (!p) return;
  S.outbox = S.outbox || [];
  const t = Date.now();
  S.outbox.push({ pid: p.pid, k: `${t.toString(36)}${rid(4)}`, rec: { ...rec, t } });
  if (S.outbox.length > 300) S.outbox.splice(0, S.outbox.length - 300);
  save();
  flushGames();
}
async function flushGames() {
  if (!fam || flushing || !S.outbox?.length) return;
  flushing = true;
  try {
    const c = await cloudReady();
    for (const item of [...S.outbox]) {
      if (S.profiles[item.pid]) await joinProfile(fam, S.profiles[item.pid]);
      try { await c.lib.set(famRef(fam, `games/${item.pid}/${item.k}`), item.rec); }
      catch (e) {
        if (!/permission/i.test(e.message || '')) break;
        // 거절됐을 때 이미 올라간 기록이면 지우고, 아니면 이 기기에 남겨 둔다
        const there = await c.lib.get(famRef(fam, `games/${item.pid}/${item.k}`)).then(s => s.exists(), () => false);
        if (!there) continue;
      }
      S.outbox = S.outbox.filter(x => x.k !== item.k);
      save();
    }
  } catch (e) {} finally { flushing = false; }
}

// ---- 기록 보기
export async function loadGames(pid, n = 200) {
  if (!S.familyCode) return [];
  const c = await cloudReady(), L = c.lib;
  const snap = await L.get(L.query(famRef(S.familyCode, 'games/' + pid), L.limitToLast(n)));
  const out = []; snap.forEach(s => { out.push({ k: s.key, ...s.val() }); });
  // 아직 못 올린 기록도 보여 준다
  for (const x of S.outbox || []) if (x.pid === pid) out.push({ k: x.k, ...x.rec, pending: true });
  return out.sort((a, b) => b.t - a.t);
}
// 다른 기기의 프로필을 이 기기로 가져오기
export function adoptRemote(pid) {
  const r = sync.remote[pid]; if (!r) return null;
  const p = migrate(JSON.parse(r.data)); p.upd = r.upd;
  S.profiles[pid] = p; sent[pid] = bodyOf(p); save();
  return p;
}
// 온라인 기록에서도 지우기
export async function deleteRemote(pid) {
  if (!S.familyCode) return;
  const c = await cloudReady(), L = c.lib, code = S.familyCode;
  if (S.profiles[pid]) await joinProfile(code, S.profiles[pid]);
  await Promise.all(['profiles/', 'games/', 'card/', 'on/'].map(k => L.remove(famRef(code, k + pid)).catch(() => {})));
  S.outbox = (S.outbox || []).filter(x => x.pid !== pid); save();
}
