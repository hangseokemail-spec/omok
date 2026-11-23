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
// 가족 폴더 안의 위치
export const famRef = (fam, path) => cloud.lib.ref(cloud.db, `fam/${fam}/${path}`);
