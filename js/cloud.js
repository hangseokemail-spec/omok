// 파이어베이스 연결: 익명 로그인 + 실시간 데이터베이스. 처음 쓸 때 한 번만 불러온다.
// 시험용: 주소에 ?emu=127.0.0.1 을 붙이면 내 컴퓨터의 에뮬레이터에 연결한다.
import { FIREBASE } from './fbconfig.js';

export const cloud = { lib: null, db: null, auth: null, uid: null, connected: false };
const connFns = new Set();
export const onConn = fn => { connFns.add(fn); return () => connFns.delete(fn); };

let readyP = null;
export function cloudReady() {
  if (readyP) return readyP;
  readyP = (async () => {
    const L = await import('../vendor/firebase.js');
    const emu = new URLSearchParams(location.search).get('emu');
    const cfg = emu ? { ...FIREBASE, apiKey: 'demo-key', projectId: 'demo-omok', databaseURL: 'https://demo-omok-default-rtdb.firebaseio.com' } : FIREBASE;
    const app = L.initializeApp(cfg);
    const auth = L.getAuth(app), db = L.getDatabase(app);
    if (emu) { L.connectAuthEmulator(auth, `http://${emu}:9099`, { disableWarnings: true }); L.connectDatabaseEmulator(db, emu, 9000); }
    await new Promise(res => { const off = L.onAuthStateChanged(auth, () => { off(); res(); }); });
    if (!auth.currentUser) await L.signInAnonymously(auth);
    Object.assign(cloud, { lib: L, db, auth, uid: auth.currentUser.uid });
    L.onValue(L.ref(db, '.info/connected'), s => { cloud.connected = !!s.val(); for (const f of connFns) try { f(cloud.connected); } catch (e) { console.error(e); } });
    return cloud;
  })();
  readyP.catch(() => { readyP = null; }); // 실패하면 다음에 다시 시도
  return readyP;
}
// 내 프로필의 주인이라고 서버에 적는다(fam/<방>/mem/<pid>/<내 로그인>). 규칙은 여기 적힌 사람에게만 그 기록을 열어 준다.
// 증거는 프로필 안에만 있는 비밀 글자(sk). 아직 없던 옛 기록은 만든 시각(created)으로 확인한다.
export const newKey = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const joined = new Map();
export function joinProfile(fam, p) {
  const uid = cloud.auth?.currentUser?.uid;
  if (!uid || !p) return Promise.resolve(false);
  if (!p.sk) p.sk = newKey();
  const key = `${uid}/${fam}/${p.pid}`, old = joined.get(key);
  if (old && (old.ok !== false || Date.now() - old.t < 60000)) return old.run; // 거절되면 1분 뒤부터 다시 해 본다
  const it = { ok: null, t: 0 };
  it.run = (async () => {
    for (const proof of [`"sk":"${p.sk}"`, `"created":${p.created}`]) {
      try { await cloud.lib.set(famRef(fam, `mem/${p.pid}/${uid}`), proof); return it.ok = true; } catch (e) {}
    }
    it.t = Date.now();
    return it.ok = false;
  })();
  joined.set(key, it);
  return it.run;
}
// 가족 폴더 안의 위치
export const famRef = (fam, path) => cloud.lib.ref(cloud.db, `fam/${fam}/${path}`);
