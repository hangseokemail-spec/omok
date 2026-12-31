// 아이디·비밀번호: 어떤 기기에서든 같은 아이디로 들어오면 같은 진행 상태로 이어 하기
// - 비밀번호는 파이어베이스 로그인(이메일/비밀번호 방식)이 암호화해서 보관한다. 데이터베이스에는 그대로 적지 않는다.
// - 데이터베이스 users/<계정>: { id, fam(방 이름), pid(프로필), name } — 본인만 읽고 쓸 수 있다.
// - 아이들은 이메일이 없으니 아이디를 내부용 주소로 바꿔 쓴다(메일은 보내지 않음).
import { cloudReady, cloud, joinProfile } from './cloud.js';

export const ID_RULE = '한글·영문·숫자 2~12자';
export const normId = id => String(id || '').trim().toLowerCase();
export const idOk = id => /^[0-9a-z가-힣]{2,12}$/.test(normId(id));
export const pwOk = pw => String(pw || '').length >= 4 && String(pw).length <= 30;
function emailOf(id) {
  const n = normId(id);
  const local = /^[a-z0-9]+$/.test(n) ? n : 'x' + [...new TextEncoder().encode(n)].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${local}@id.omok-byeolbit.com`;
}
const pwOf = pw => `${pw}#omok`; // 파이어베이스는 6자 이상만 받아서, 아이들이 쓰기 쉬운 4자리도 되게 뒤에 붙인다

const MSG = {
  'auth/email-already-in-use': '이미 있는 아이디예요. 다른 아이디를 써 주세요',
  'auth/invalid-credential': '아이디나 비밀번호가 맞지 않아요',
  'auth/wrong-password': '아이디나 비밀번호가 맞지 않아요',
  'auth/user-not-found': '아이디나 비밀번호가 맞지 않아요',
  'auth/invalid-email': `아이디는 ${ID_RULE}로 써 주세요`,
  'auth/too-many-requests': '너무 많이 시도했어요. 잠시 뒤에 다시 해 주세요',
  'auth/network-request-failed': '인터넷 연결을 확인해 주세요',
  'auth/requires-recent-login': '지금 비밀번호를 다시 확인해야 해요',
  'auth/weak-password': '비밀번호를 4자 이상으로 써 주세요',
};
export const errMsg = e => MSG[e?.code] || (e?.message?.includes('PERMISSION') ? '저장 권한이 없어요' : '잘 안 됐어요. 다시 해 주세요');

// 지금 프로필에 아이디 만들기
export async function createAccount(id, pw, p, fam) {
  const c = await cloudReady(), L = c.lib;
  const cred = await L.createUserWithEmailAndPassword(c.auth, emailOf(id), pwOf(pw));
  const uid = cred.user.uid;
  await joinProfile(fam, p); // 새 로그인도 이 프로필의 주인으로
  await L.set(L.ref(c.db, 'users/' + uid), { id: normId(id), fam, pid: p.pid, name: p.name, created: Date.now() });
  c.uid = uid;
  return { id: normId(id), uid };
}

// 아이디로 들어가기 → { id, fam, pid, name, data(프로필 JSON 글자), upd }
export async function login(id, pw, room) {
  const c = await cloudReady(), L = c.lib;
  const cred = await L.signInWithEmailAndPassword(c.auth, emailOf(id), pwOf(pw));
  c.uid = cred.user.uid;
  const rec = (await L.get(L.ref(c.db, 'users/' + cred.user.uid))).val();
  if (!rec || !rec.fam || !rec.pid) throw Object.assign(new Error('기록 없음'), { code: 'omok/no-record' });
  // 한 방(room)에 있는 기록과 예전 가족 코드 폴더 기록 중 더 나중 것을 쓴다
  const read = f => L.get(L.ref(c.db, `fam/${f}/profiles/${rec.pid}`)).then(s => s.val()).catch(() => null);
  const [a, b] = await Promise.all([read(room || rec.fam), room && rec.fam !== room ? read(rec.fam) : null]);
  const prof = !a ? b : !b ? a : ((b.upd || 0) > (a.upd || 0) ? b : a);
  if (room && rec.fam !== room) L.update(L.ref(c.db, 'users/' + cred.user.uid), { fam: room }).catch(() => {});
  return { ...rec, fam: room || rec.fam, data: prof?.d || null, upd: prof?.upd || 0 };
}

// 아이디가 가리키는 방·프로필 고치기
export async function updateAccount(patch) {
  const c = await cloudReady(), L = c.lib, u = c.auth.currentUser;
  if (!u || u.isAnonymous) return;
  await L.update(L.ref(c.db, 'users/' + u.uid), patch);
}

export async function changePassword(id, oldPw, newPw) {
  const c = await cloudReady(), L = c.lib;
  let u = c.auth.currentUser;
  if (!u || u.isAnonymous || u.email !== emailOf(id)) u = (await L.signInWithEmailAndPassword(c.auth, emailOf(id), pwOf(oldPw))).user;
  else await L.reauthenticateWithCredential(u, L.EmailAuthProvider.credential(emailOf(id), pwOf(oldPw)));
  await L.updatePassword(u, pwOf(newPw));
}
