// 오목 별빛 대모험 — 화면과 흐름
import { VERSION, BUILD_DATE, CHANGELOG } from './version.js';
import { S, P, save, profiles, newProfile, setActive, deleteProfile, touchDay, addXP, unlock, has, rewardLabel, boxChoices, checkAchievements,
  applyRating, previewDelta, exportProfile, importProfile, rollSeason, today, migrate } from './store.js';
import { WORLDS, MISSIONS, missionNow, stageInfo, stageSetup, SCENES, sceneById, STONES, BOARDS, EFFECTS, POSES, AVATARS_FREE, AVATARS_MORE, LEVEL_REWARDS,
  levelTitle, xpNeed, tierOf, stepFloor, STEP_POINTS, MAX_STEP, ACHIEVEMENTS, TIER_ANIMALS } from './data.js';
import { rng32, BLACK, WHITE, createBoard, play, lineStones, blockedFour, SIZES, SIZE0, sizeOf } from './engine/core.js';
import { inInk } from './engine/rules.js';
import { SPELLS, canCast, windTargets } from './engine/magic.js';
import { ruleCard, ruleTitle, spellIcon } from './rulecards.js';
import { Game } from './game.js';
import { BoardView } from './boardview.js';
import { bossScenes, thawed } from './boardfx.js';
import { askAI } from './aiclient.js';
import { sound } from './audio.js';
import './musicbtn.js';
import { initScene, setScene, setSad, currentScene } from './scenes.js';
import { initFx, burst, shower, shake, stamp, floatText, calm } from './fx.js';
import { online, knowsSize } from './online.js';
import { ART } from './art.js';
import { pickPhoto, isPhoto } from './photo.js';
import { LESSONS, WORLD_TIPS, lessonBoard, cutBoard } from './lessons.js';
import { ID_RULE, idOk, pwOk, normId, createAccount, login as accountLogin, changePassword, updateAccount, errMsg } from './account.js';
import { sync, startSync, stopSync, logGame, loadGames, deleteRemote, pushSoon } from './sync.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const josa = (w, a, b) => { const c = String(w).trim().charCodeAt(String(w).trim().length - 1) - 0xac00; return w + (c >= 0 && c < 11172 && c % 28 ? a : b); }; // 받침에 맞는 토씨
const wait = ms => new Promise(r => setTimeout(r, ms));
const app = $('#app');
let warnTurn = 0;
let cleanups = [], cur = null, playMs = 0, playT0 = 0, restNext = 0, seenScenes = [];

// ---------------- 공통 도구
function go(name, arg) {
  for (const f of cleanups) try { f(); } catch (e) {}
  cleanups = []; cur = name;
  if (name !== 'game') { if (pendingUpdate) checkUpdate(); setTimeout(showLetters, 600); }
  // 앞 화면의 누름 처리와 레벨 업·도장이 다음 화면에 남지 않게
  app.onclick = null; $$('.levelup, .stamp, .float-text').forEach(e => e.remove());
  app.innerHTML = ''; app.className = 'screen-' + name; window.scrollTo(0, 0);
  SCREENS[name](arg);
  if (online.state !== 'off' && !['game'].includes(name)) online.setStatus(S.settings.noInvites ? 'busy' : 'idle');
}
function toast(msg, ms = 2600, cls = '') {
  if (cls === 'warn') $$('#toasts .warn').forEach(e => e.remove()); // 경고는 한 장만
  const t = document.createElement('div'); t.className = 'toast ' + cls; t.innerHTML = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 400);
}
function modal(html, { cls = '', dismiss = true } = {}) {
  const m = document.createElement('div'); m.className = 'modal-back';
  m.innerHTML = `<div class="modal ${cls}">${html}</div>`;
  $('#modals').appendChild(m);
  let done; const p = new Promise(r => done = r);
  const close = m.closeModal = (v) => { if (!m.isConnected) return; m.classList.add('out'); setTimeout(() => m.remove(), 200); done(v); };
  if (dismiss) m.addEventListener('pointerdown', e => { if (e.target === m) close(null); });
  m.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) { sound.play('click'); close(b.dataset.v); } });
  return { el: m, close, done: p };
}
function confirmBox(text, yes = '네', no = '아니요') {
  return modal(`<p class="big-q">${text}</p><div class="row"><button class="btn" data-v="no">${no}</button><button class="btn primary" data-v="yes">${yes}</button></div>`).done.then(v => v === 'yes');
}
// 그림이 있으면 그림, 없으면 이모지
const img = (src, alt) => `<img class="avimg" src="${src}" alt="${esc(alt || '')}" draggable="false">`;
const avFace = a => ART.avatar[a] ? img(ART.avatar[a], a) : esc(a || '🙂');
const foeFace = f => f.img ? img(f.img, f.name) : esc(f.emoji);
const photoImg = (src, alt) => `<img class="avimg photo" src="${src}" alt="${esc(alt || '')}" draggable="false">`;
// 사진 > 캐릭터 그림 > 이모지 순서로 얼굴을 보여 준다 (x: {photo?, img?, avatar, name})
const faceOf = x => x?.photo && isPhoto(x.photo) ? photoImg(x.photo, x.name) : x?.img ? img(x.img, x.name) : avFace(x?.avatar);
const myPhoto = p => p && p.photo && p.showPhoto !== false ? p.photo : null;
const plFace = faceOf;
const guideFace = k => ART.guide[k] ? img(ART.guide[k], '느리') : '🐢';
const avatarOf = p => faceOf({ photo: myPhoto(p), name: p?.name, avatar: p?.avatar });
function titleBadge(p) {
  const t = levelTitle(p.level);
  return `<span class="lv-badge" style="--c:${t.color === 'rainbow' ? '#ff5a7a' : t.color}">Lv.${p.level} ${esc(p.equip.title || t.name)}</span>`;
}
function tierBadge(step, r) { const t = tierOf(step); return `<span class="tier-badge">${t.label}${r ? ` <small>${r}점</small>` : ''}</span>`; }
function xpBar(p) { const need = xpNeed(p.level), pct = p.level >= 100 ? 100 : Math.round(100 * p.xp / need); return `<div class="xpbar"><i style="width:${pct}%"></i><span>${p.level >= 100 ? 'MAX' : `${p.xp}/${need}`}</span></div>`; }
function pickScene(p) {
  const pool = (p.favScenes?.length ? p.favScenes : p.unlocked.scene).filter(Boolean);
  const fresh = pool.filter(s => !seenScenes.includes(s));
  const arr = fresh.length ? fresh : pool;
  const unseen = arr.filter(s => !(p.stats.scenes || []).includes(s));
  const choose = unseen.length && Math.random() < 0.6 ? unseen : arr;
  const id = choose[(Math.random() * choose.length) | 0] || 'spring';
  seenScenes.push(id); if (seenScenes.length > 5) seenScenes.shift();
  return id;
}
function homeScene() { const p = P(); setScene(p ? pickScene(p) : 'spring', { calm: true }); }
function stageCleared(p, n) { const s = p.stages[n]; return !!(s && (s.stars > 0 || s.skipped)); }
function stagePlayable(p, n) { return n === 1 || stageCleared(p, n - 1) || stageCleared(p, n); }
function nextStage(p) { for (let n = 1; n <= 100; n++) if (!stageCleared(p, n)) return n; return 100; }
// 힌트는 한 판에 1번(81단계부터는 없음)
function limitsFor(n) { if (n <= 20) return { undo: -1, hint: 1 }; if (n <= 50) return { undo: 3, hint: 1 }; if (n <= 80) return { undo: 1, hint: 1 }; return { undo: 0, hint: 0 }; }

// ---------------- 시작
function boot() {
  initScene($('#scene')); initFx($('#fx'));
  $('#ver').textContent = `오목 별빛 대모험 v${VERSION} · ${BUILD_DATE.replace(/-/g, '.')}`;
  $('#ver').onclick = showChangelog;
  const q = new URLSearchParams(location.search);
  // 예전 가족 링크(?f=…)로 들어와도 모두 같은 방 — 주소만 깔끔히
  if (['f', 'family', 'room'].some(k => q.has(k))) { ['f', 'family', 'room'].forEach(k => q.delete(k)); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '')); }
  const unlockAudio = () => { sound.unlock(); window.removeEventListener('pointerdown', unlockAudio, true); };
  window.addEventListener('pointerdown', unlockAudio, true);
  // 음악 단추: 끄면 음악만 0으로, 켜면 끄기 전 크기로 되돌린다(설정의 막대와 같은 값)
  MusicBtn.init({ on: () => S.settings.bgm > 0, live: () => sound.live(), set(v) {
    const st = S.settings; if (!v) st.bgmOn = st.bgm; st.bgm = v ? st.bgmOn || 0.45 : 0;
    save(); sound.unlock(); if (sound.ctx?.state === 'suspended') sound.ctx.resume(); sound.setVolumes(); if ($('#s-bgm')) $('#s-bgm').value = st.bgm; } });
  document.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('[data-v]') && !e.target.closest('.nosnd')) sound.play('click', { vol: 0.7 }); }, true);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  if (S.seenVersion && S.seenVersion !== VERSION) setTimeout(() => toast(`✨ 새 버전 v${VERSION}으로 업데이트됐어요! <u>무엇이 바뀌었는지 보기</u>`, 6000, 'clickable'), 1200);
  S.seenVersion = VERSION; save();
  online.on('invite', onInvite);
  online.on('letter', onLetter);
  window.addEventListener('pagehide', () => online.goodbye());
  window.addEventListener('pageshow', e => { if (e.persisted) { online.disconnect(); connectOnline(); } });
  // 새 버전이 올라오면 자동으로 새로 고침(대국 중이면 끝난 뒤)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkUpdate(); });
  setInterval(checkUpdate, 5 * 60000);
  online.on('start', g => onOnlineStart(g));
  online.on('cancel', () => { if (inviteModal) { inviteModal.close('gone'); toast('신청이 취소됐어요'); } });
  // 파이어베이스 기록 맞추기
  let remoteT = null;
  sync.on('remote', () => { if (cur === 'profiles') { clearTimeout(remoteT); remoteT = setTimeout(() => { if (cur === 'profiles') go('profiles'); }, 300); } });
  sync.on('pulled', pid => { if (pid === S.active && ['home', 'settings', 'custom', 'achievements'].includes(cur)) { toast('☁️ 다른 기기에서 한 기록을 받아왔어요'); go(cur); } });
  homeScene();
  const p = P();
  startSync();
  if (!p && !profiles().length) autoProfile();
  else if (!p) go('profiles');
  else { touchDay(p); save(); connectOnline(); go('home'); }
  // 아이디가 예전 가족 코드를 가리키고 있으면 한 방으로 고쳐 둔다
  if (p?.account && S.accRoom !== S.familyCode) updateAccount({ fam: S.familyCode }).then(() => { S.accRoom = S.familyCode; save(); }).catch(() => {});
  online.on('dupe', onDupe);
}
// ---------------- 아이디·비밀번호 (어느 기기에서든 같은 상태로)
function accForm(m, onOk) {
  const ok = $('#ac-ok', m.el), err = $('#ac-err', m.el);
  // 비밀번호 보이기(아이들이 잘못 쳤는지 볼 수 있게)
  const form = $('.acc-form', m.el);
  form.insertAdjacentHTML('beforeend', '<button type="button" class="acc-eye" id="ac-eye">👁️ 비밀번호 보이기</button>');
  $('#ac-eye', m.el).onclick = e => {
    const pws = [...m.el.querySelectorAll('input[data-pw]')], show = pws[0]?.type === 'password';
    pws.forEach(i => { i.type = show ? 'text' : 'password'; });
    e.currentTarget.textContent = show ? '🙈 비밀번호 숨기기' : '👁️ 비밀번호 보이기';
  };
  const run = async () => {
    err.textContent = ''; ok.disabled = true; const old = ok.textContent; ok.textContent = '잠깐만요…';
    try { await onOk(msg => { err.textContent = msg; }); } catch (e) { console.warn(e); err.textContent = e.code === 'omok/no-record' ? '이 아이디에 연결된 기록을 못 찾았어요' : errMsg(e); }
    ok.disabled = false; ok.textContent = old;
  };
  ok.onclick = run;
  m.el.addEventListener('keydown', e => { if (e.key === 'Enter') run(); });
  setTimeout(() => $('input', m.el)?.focus(), 100);
}
// 아이디로 들어가기
function showLogin() {
  const m = modal(`<h2>🔑 아이디로 들어가기</h2><p class="hint-text">다른 기기에서 만든 아이디로 들어오면 레벨·별·업적이 그대로 이어져요.</p>
    <div class="acc-form"><label>아이디<input id="ac-id" maxlength="12" autocapitalize="off" autocomplete="username" spellcheck="false"></label>
    <label>비밀번호<input id="ac-pw" type="password" data-pw maxlength="30" autocomplete="current-password"></label></div>
    <p class="acc-err" id="ac-err"></p>
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" id="ac-ok">들어가기</button></div>
    <p class="hint-text">비밀번호를 잊었으면: 그 프로필이 있는 기기에서 설정 › "아이디 새로 만들기"</p>`, { dismiss: false });
  accForm(m, async fail => {
    const id = $('#ac-id', m.el).value, pw = $('#ac-pw', m.el).value;
    if (!idOk(id)) return fail(`아이디는 ${ID_RULE}예요`);
    if (!pwOk(pw)) return fail('비밀번호를 써 주세요');
    const res = await accountLogin(id, pw, S.familyCode);
    m.close('ok');
    await applyLogin(res);
  });
  return m.done;
}
async function applyLogin(res) {
  if (!res.data) { toast('이 아이디의 기록을 아직 못 받았어요. 잠시 뒤 다시 해 주세요'); return; }
  const before = P();
  // 이 기기에서 방금 자동으로 만든(아직 한 판도 안 둔) 프로필은 정리
  if (before && before.pid !== res.pid && before.autoName && !before.stats.games) { try { await deleteRemote(before.pid); } catch (e) {} deleteProfile(before.pid); }
  const fresh = migrate(JSON.parse(res.data)); fresh.upd = res.upd;
  const local = S.profiles[res.pid];
  if (!local) S.profiles[res.pid] = fresh;
  else if ((res.upd || 0) >= (local.upd || 0)) { for (const k of Object.keys(local)) delete local[k]; Object.assign(local, fresh); }
  const p = S.profiles[res.pid];
  p.account = { id: res.id }; delete p.autoName; S.accRoom = S.familyCode;
  setActive(p.pid); touchDay(p); save(); connectOnline(); go('home');
  sound.play('levelup'); toast(`${guideFace('clap')} <b>${esc(p.name)}</b>, 다시 만나서 반가워요! 이어서 해요`, 3000);
}
// 지금 프로필에 아이디 만들기
function showCreateAccount() {
  const p = P();
  const m = modal(`<h2>🔑 아이디 만들기</h2><p class="hint-text"><b>${esc(p.name)}</b>의 기록에 아이디를 붙여요. 휴대폰·태블릿·컴퓨터 어디서든 이 아이디로 들어오면 그대로 이어져요.</p>
    <div class="acc-form"><label>아이디 <small>${ID_RULE}</small><input id="ac-id" maxlength="12" autocapitalize="off" autocomplete="username" spellcheck="false"></label>
    <label>비밀번호 <small>4자 이상</small><input id="ac-pw" type="password" data-pw maxlength="30" autocomplete="new-password"></label>
    <label>비밀번호 한 번 더<input id="ac-pw2" type="password" data-pw maxlength="30" autocomplete="new-password"></label></div>
    <p class="acc-err" id="ac-err"></p>
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" id="ac-ok">만들기</button></div>
    <p class="hint-text">비밀번호는 암호화되어 보관돼요. 아이디와 비밀번호는 꼭 기억하고, 엄마·아빠에게도 알려 두세요!</p>`, { dismiss: false });
  accForm(m, async fail => {
    const id = $('#ac-id', m.el).value, pw = $('#ac-pw', m.el).value, pw2 = $('#ac-pw2', m.el).value;
    if (!idOk(id)) return fail(`아이디는 ${ID_RULE}로 써 주세요 (띄어쓰기·기호 없이)`);
    if (!pwOk(pw)) return fail('비밀번호를 4자 이상으로 써 주세요');
    if (pw !== pw2) return fail('비밀번호 두 개가 달라요');
    const a = await createAccount(id, pw, p, S.familyCode);
    p.account = { id: a.id }; delete p.autoName; S.accRoom = S.familyCode; save(); pushSoon();
    m.close('ok'); sound.play('achieve');
    await modal(`<div class="waiting"><span class="foe-big">🔑</span><h2>아이디를 만들었어요!</h2><p>아이디 <b>${esc(a.id)}</b></p>
      <p>다른 기기에서는 처음 화면이나 설정의 <b>"🔑 아이디로 들어가기"</b>를 누르고 이 아이디와 비밀번호를 쓰면 돼요.</p>
      <div class="row"><button class="btn primary" data-v="ok">알겠어!</button></div></div>`).done;
    go(cur);
  });
  return m.done;
}
function showChangePw() {
  const p = P(); if (!p.account) return;
  const m = modal(`<h2>🔒 비밀번호 바꾸기</h2><p class="hint-text">아이디 <b>${esc(p.account.id)}</b></p>
    <div class="acc-form"><label>지금 비밀번호<input id="ac-old" type="password" data-pw maxlength="30" autocomplete="current-password"></label>
    <label>새 비밀번호 <small>4자 이상</small><input id="ac-pw" type="password" data-pw maxlength="30" autocomplete="new-password"></label>
    <label>새 비밀번호 한 번 더<input id="ac-pw2" type="password" data-pw maxlength="30" autocomplete="new-password"></label></div>
    <p class="acc-err" id="ac-err"></p>
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" id="ac-ok">바꾸기</button></div>`, { dismiss: false });
  accForm(m, async fail => {
    const old = $('#ac-old', m.el).value, pw = $('#ac-pw', m.el).value, pw2 = $('#ac-pw2', m.el).value;
    if (!pwOk(pw)) return fail('새 비밀번호를 4자 이상으로 써 주세요');
    if (pw !== pw2) return fail('새 비밀번호 두 개가 달라요');
    await changePassword(p.account.id, old, pw);
    m.close('ok'); toast('🔒 비밀번호를 바꿨어요!');
  });
}

// 귀여운 이름을 자동으로 지어 바로 시작 (이름은 홈에서 언제든 바꿀 수 있음)
const NICK_A = ['반짝', '씩씩', '용감', '콩콩', '말랑', '쌩쌩', '방긋', '튼튼', '날쌘', '포근'];
const NICK_B = { '🐰': '토끼', '🐻': '곰', '🦊': '여우', '🐯': '호랑이', '🐼': '판다', '🐸': '개구리', '🐱': '고양이', '🐶': '강아지' };
function autoProfile() {
  const taken = new Set([...profiles().map(x => x.name), ...online.list().map(x => x.name), ...Object.values(sync.remote).map(x => x.name)]);
  let av, name;
  for (let i = 0; i < 30; i++) {
    av = AVATARS_FREE[(Math.random() * AVATARS_FREE.length) | 0];
    name = NICK_A[(Math.random() * NICK_A.length) | 0] + NICK_B[av];
    if (!taken.has(name)) break;
    name = name.slice(0, 6) + ((Math.random() * 90 + 10) | 0);
  }
  const np = newProfile(name.slice(0, 8), av); np.autoName = true;
  touchDay(np); const got = checkAchievements(np, null); save();
  connectOnline(); go('home');
  toast(`${guideFace('clap')} <b>${esc(np.name)}</b> 이름으로 시작해요! 위에서 이름을 바꿀 수 있어요`, 3500);
  showAchievements(got);
  return np;
}
// 같은 프로필이 다른 기기에서도 켜져 있으면 서로 안 보이니 알려 준다
let dupeAsked = false;
async function onDupe() {
  if (dupeAsked || (G && !G.over)) return;
  dupeAsked = true;
  const p = P();
  if (p.account) { await modal(`<p class="big-q">이 아이디(${esc(p.account.id)})로 다른 기기에서도 들어와 있어요</p><p>한 번에 한 기기에서만 하는 게 좋아요. 다른 기기에서 한 기록도 자동으로 합쳐져요.</p><div class="row"><button class="btn primary" data-v="ok">알겠어요</button></div>`).done; return; }
  const v = await modal(`<p class="big-q">'${esc(p.name)}' 프로필이 다른 기기에서도 켜져 있어요</p>
    <p>같은 사람끼리는 서로 안 보이고 대전도 할 수 없어요. 이 기기에서는 다른 사람으로 할까요?</p>
    <div class="col"><button class="btn primary" data-v="new">✨ 이 기기는 새 이름으로 하기</button><button class="btn" data-v="pick">👥 다른 프로필 고르기</button><button class="btn" data-v="no">그대로 두기</button></div>`).done;
  if (v === 'new') { online.disconnect(); autoProfile(); }
  else if (v === 'pick') go('profiles');
}
let pendingUpdate = false;
async function checkUpdate() {
  try {
    const t = await fetch('js/version.js?u=' + Date.now(), { cache: 'no-store' }).then(r => r.text());
    const v = (t.match(/VERSION = '([\d.]+)'/) || [])[1];
    if (!v || v === VERSION) return;
    if (G && !G.over) { pendingUpdate = true; return; }
    pendingUpdate = false;
    toast(`✨ 새 버전 v${esc(v)}이 나왔어요! 새로 고칠게요`, 2500);
    setTimeout(() => location.reload(), 2000);
  } catch (e) {}
}
function connectOnline() { startSync(); const p = P(); if (p) online.connect(S.familyCode, p); }

function showChangelog() {
  const items = CHANGELOG.map(c => `<h3>v${c.v} <small>${c.date}</small></h3><ul>${c.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('');
  modal(`<h2>📜 업데이트 내역</h2><div class="scroll">${items}</div><div class="row"><button class="btn primary" data-v="ok">닫기</button></div>`);
}
$('#toasts').addEventListener('click', e => { if (e.target.closest('.clickable')) showChangelog(); });

// ---------------- 화면들
const SCREENS = {};

SCREENS.profiles = () => {
  sound.bgm('title');
  const list = profiles();
  app.innerHTML = `<div class="panel center-col"><h1 class="logo">⚫ 오목 별빛 대모험 ⚪</h1><p class="sub">누가 할까요?</p>
    <div class="profile-grid">${list.map(p => `<button class="profile-card" data-pid="${p.pid}"><span class="av-big">${avatarOf(p)}</span><b>${esc(p.name)}</b>${titleBadge(p)}${tierBadge(p.rating.step)}</button>`).join('')}
    <button class="profile-card add" data-add="1"><span class="av-big">➕</span><b>새 프로필</b><small>한 사람씩 만들어요</small></button>
    <button class="profile-card add" data-login="1"><span class="av-big">🔑</span><b>아이디로<br>들어가기</b><small>내 아이디와 비밀번호</small></button></div>
    <p class="hint-text">다른 기기에서 하던 기록은 🔑 아이디로 들어가면 그대로 이어져요.</p></div>`;
  app.onclick = async e => {
    if (e.target.closest('[data-login]')) { showLogin(); return; }
    const c = e.target.closest('[data-pid]');
    if (c) { setActive(c.dataset.pid); touchDay(P()); save(); connectOnline(); go('home'); }
    if (e.target.closest('[data-add]')) go('create');
  };
};

SCREENS.create = () => {
  sound.bgm('title');
  let av = AVATARS_FREE[(Math.random() * AVATARS_FREE.length) | 0], photo = null;
  const pickHtml = () => (photo ? `<button class="av-opt ${av === '__photo' ? 'on' : ''}" data-a="__photo">${photoImg(photo, '내 사진')}</button>` : '')
    + AVATARS_FREE.map(a => `<button class="av-opt ${a === av ? 'on' : ''}" data-a="${a}">${avFace(a)}</button>`).join('');
  app.innerHTML = `<div class="panel center-col"><h1 class="logo">⚫ 오목 별빛 대모험 ⚪</h1>
    <p class="sub">내 캐릭터를 골라요</p>
    <div class="av-pick">${pickHtml()}</div>
    <div class="photo-row"><span>내 사진으로 하기</span><button class="btn small" id="ph-album">🖼️ 사진함</button><button class="btn small" id="ph-cam">📷 사진 찍기</button></div>
    <label class="field">이름 (8글자까지)<input id="nm" maxlength="8" placeholder="예: 별명" autocomplete="off"></label>
    <div class="row"><button class="btn" id="cancel" ${profiles().length ? '' : 'hidden'}>돌아가기</button><button class="btn primary big" id="ok">시작하기!</button></div>
    <button class="btn small" id="create-login">🔑 아이디가 있어요</button>
    <p class="hint-text">이름은 온라인 대전에서 다른 사람에게도 보여요.</p></div>`;
  app.onclick = e => {
    const a = e.target.closest('[data-a]');
    if (a) { av = a.dataset.a; $$('.av-opt').forEach(b => b.classList.toggle('on', b.dataset.a === av)); }
  };
  const getPhoto = async how => {
    const url = await pickPhoto(how, modal, toast);
    if (!url) return;
    photo = url; av = '__photo'; $('.av-pick').innerHTML = pickHtml(); sound.play('pop');
  };
  $('#ph-album').onclick = () => getPhoto('album');
  $('#ph-cam').onclick = () => getPhoto('camera');
  $('#cancel').onclick = () => go('profiles');
  if ($('#create-login')) $('#create-login').onclick = () => showLogin();
  $('#ok').onclick = () => {
    const name = $('#nm').value.trim();
    if (!name) { toast('이름을 써 주세요'); $('#nm').focus(); return; }
    const p = newProfile(name, av === '__photo' ? AVATARS_FREE[0] : av);
    if (photo) { p.photo = photo; p.showPhoto = av === '__photo'; }
    touchDay(p);
    const got = checkAchievements(p, null); save();
    connectOnline();
    go('home');
    showAchievements(got);
  };
};

SCREENS.home = () => {
  const p = P(); if (!p) return go('profiles');
  sound.bgm('title');
  rollSeason(p);
  const next = nextStage(p), achN = Object.keys(p.achievements).length;
  const wn = Math.ceil(next / 10), world = WORLDS[wn - 1], base = (wn - 1) * 10, ni = stageInfo(next);
  // 돌 열 개의 자리: 검은 돌 다섯, 흰 돌 다섯이 저마다 오목 한 줄 (9×9 칸)
  const SPOTS = [[2, 7], [3, 7], [4, 7], [5, 7], [6, 7], [7, 6], [6, 5], [5, 4], [4, 3], [3, 2]];
  const famState = () => online.state === 'on' ? `${online.list().filter(m => m.online).length}명 접속 중` : '연결 중';
  const glyph = {
    cus: '<path d="M16 4a12 12 0 1 0 0 24c2.4 0 3-1.6 2.2-3.2-.9-1.900.3-3.800 2.500-3.800H24a4 4 0 0 0 4-4C28 9.500 22.600 4 16 4Z"/><circle cx="10" cy="15" r="1.700"/><circle cx="14.500" cy="9.800" r="1.700"/><circle cx="21" cy="10.800" r="1.700"/>',
    ach: '<path d="M10 5h12v7a6 6 0 0 1-12 0Z"/><path d="M10 7H5c0 5 2 7 5.500 7M22 7h5c0 5-2 7-5.500 7M16 18v5M11 27h10M13 27c0-2.500 1-4 3-4s3 1.500 3 4"/>',
    rec: '<path d="M6 26V17M13 26V11M20 26v-6M27 26V6"/>',
    set: '<path d="M5 10h13M24 10h3M5 22h3M14 22h13"/><circle cx="21" cy="10" r="3"/><circle cx="11" cy="22" r="3"/>' };
  const g = k => `<svg viewBox="0 0 32 32" aria-hidden="true">${glyph[k]}</svg>`;
  app.innerHTML = `<div class="home hb">
    <div class="hb-board" aria-label="${esc(world.name)} 지도">
      <svg class="hb-lines" viewBox="0 0 90 90" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<path d="M5 ${i * 10 + 5}H85M${i * 10 + 5} 5V85"/>`).join('')}<circle cx="25" cy="25" r=".9"/><circle cx="65" cy="25" r=".9"/><circle cx="45" cy="45" r=".9"/><circle cx="25" cy="65" r=".9"/><circle cx="65" cy="65" r=".9"/></svg>
      ${SPOTS.map(([x, y], i) => { const n = base + i + 1, f = stageInfo(n), st = p.stages[n]?.stars || 0, ok = stagePlayable(p, n);
        return `<button class="hb-st ${i < 5 ? 'k' : 'w'} ${f.boss ? 'boss' : ''} ${ok ? '' : 'far'} ${n === next ? 'now' : ''}" data-n="${n}" style="--x:${x};--y:${y};--i:${i}" aria-label="${n}단계 ${esc(f.foe.name)}">${ok || f.boss ? foeFace(f.foe) : `<em>${n}</em>`}${st ? `<i>${'★'.repeat(st)}</i>` : ''}</button>`; }).join('')}
      <button class="hb-me nosnd" id="swap" title="프로필 바꾸기">${avatarOf(p)}</button>
      <div class="hb-world"><b>${esc(world.name)}</b><button id="adv">다른 세계 보기</button></div>
    </div>
    <div class="hb-side">
      <h1>오목 별빛<br>대모험</h1>
      <div class="hb-who"><div class="hb-nm"><b>${esc(p.name)}</b><span>레벨 ${p.level}, ${tierOf(p.rating.step).label.replace(/^[^가-힣]+/, '').replace(/\s*★/, '')} 등급</span></div>${MusicBtn.html('nosnd')}${xpBar(p)}
        ${p.autoName ? `<div class="hb-link"><button id="nmopen">이름 정하기</button><button id="haveid">아이디가 있어요</button></div><div class="hb-name" hidden><input id="nm2" maxlength="8" placeholder="진짜 이름이나 별명" autocomplete="off"><button id="nm2ok">정하기</button></div>` : !p.account ? `<div class="hb-link"><button id="mkid">아이디 만들고 어디서나 이어 하기</button></div>` : ''}</div>
      <button class="hb-go" id="go1"><span>${foeFace(ni.foe)}</span><b>${next}단계 시작</b><small>상대는 ${esc(ni.foe.name)}</small></button>
      ${p.boxes > 0 ? `<button class="hb-box" id="box">선택 상자 ${p.boxes}개 열기</button>` : ''}
      <div class="hb-vs">
        <button id="two"><span class="duo">${avatarOf(p)}${avFace(p.avatar === '🐶' ? '🐰' : '🐶')}</span><b>둘이 하기</b><small>한 기기에서 같이</small></button>
        <div class="hb-on"><button id="on"><b>온라인 대전</b><small>${famState()}</small></button><div id="famstrip"></div></div>
      </div>
      <div class="hb-more">
        <button id="cus"><span class="k">${g('cus')}</span>꾸미기</button><button id="ach"><span class="w">${g('ach')}</span>업적</button>
        <button id="rec"><span class="k">${g('rec')}</span>기록</button><button id="set"><span class="w">${g('set')}</span>설정</button>
      </div>
    </div></div>`;
  $('.hb-board').onclick = e => { const b = e.target.closest('[data-n]'); if (!b) return; const n = +b.dataset.n; if (!stagePlayable(p, n)) { toast('앞 단계를 먼저 깨요!'); return; } stageModal(n); };
  $('#go1').onclick = () => stageModal(next);
  if ($('#nmopen')) $('#nmopen').onclick = () => { $('.hb-name').hidden = false; $('.hb-link').hidden = true; $('#nm2').focus(); };
  $('#swap').onclick = () => go('profiles');
  $('#adv').onclick = () => go('map');
  $('#two').onclick = () => go('local');
  $('#on').onclick = () => go('lobby');
  $('#ach').onclick = () => go('achievements');
  $('#rec').onclick = () => go('records', S.active);
  $('#cus').onclick = () => go('custom');
  $('#set').onclick = () => go('settings');
  if ($('#box')) $('#box').onclick = () => openBox();
  // 이 링크로 들어온 사람: 접속한 사람 먼저. 누르면 바로 대전 신청
  const strip = () => {
    const el = $('#famstrip'); if (!el) return;
    const list = online.list();
    const html = [...list].sort((a, b) => !!b.online - !!a.online).slice(0, 3).map(m => `<button class="hb-f ${m.online ? 'on' : ''}" data-ch="${esc(m.pid)}" title="${esc(m.name)}에게 대전 신청">${faceOf(m)}<small>${esc(m.name)}</small></button>`).join('') || `<small class="hb-none">${online.state === 'on' ? '다른 기기에서 열면 여기에 나타나요' : ''}</small>`;
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
  };
  strip();
  if ($('#famstrip')) $('#famstrip').onclick = e => { const b = e.target.closest('[data-ch]'); if (b) challenge(b.dataset.ch); };
  if ($('#nm2ok')) $('#nm2ok').onclick = () => { const v = $('#nm2').value.trim(); if (!v) { $('#nm2').focus(); return; } p.name = v.slice(0, 8); delete p.autoName; save(); online.publishProfile(p); toast(`반가워요, ${esc(p.name)}!`); go('home'); };
  if ($('#haveid')) $('#haveid').onclick = () => showLogin();
  if ($('#mkid')) $('#mkid').onclick = () => showCreateAccount();
  const off = online.on('members', () => { if (cur === 'home') { strip(); const el = $('#on small'); if (el) el.textContent = famState(); } });
  const off2 = online.on('state', () => online.emit('members'));
  cleanups.push(off, off2);
};

async function openBox() {
  const p = P(); if (!p.boxes) return;
  const ch = boxChoices(p);
  if (!ch.length) { p.boxes = 0; save(); toast('이미 모든 꾸미기를 모았어요! 대단해요 🎉'); return go('home'); }
  const label = ([k, v]) => rewardLabel(k, v);
  const icon = ([k, v]) => k === 'avatar' ? v : k === 'scene' ? '🏞️' : k === 'stone' ? '⚫' : k === 'board' ? '🟫' : k === 'effect' ? '🎆' : k === 'pose' ? '🕺' : '🎁';
  sound.play('open');
  const v = await modal(`<h2>🎁 선택 상자</h2><p>마음에 드는 걸 하나 골라요! (안 고른 건 다음 상자에 다시 나와요)</p>
    <div class="box-choices">${ch.map((c, i) => `<button class="box-opt" data-v="${i}"><span>${icon(c)}</span><b>${esc(label(c))}</b></button>`).join('')}</div>`, { dismiss: false }).done;
  const c = ch[+v]; unlock(p, c[0], c[1]); p.boxes--; save();
  sound.jingle('achieve'); burst({ n: 60, chars: ['🎁', '✨', '⭐'] });
  toast(`${icon(c)} ${esc(josa(label(c), '을', '를'))} 얻었어요!`);
  go('home');
}

// ---------------- 모험 지도
let mapWorld = null;
SCREENS.map = () => {
  const p = P(); sound.bgm('map');
  const nx = nextStage(p);
  if (!mapWorld) mapWorld = Math.ceil(nx / 10);
  const w = WORLDS[mapWorld - 1];
  const worldOpen = n => stagePlayable(p, (n - 1) * 10 + 1);
  let stars = 0; for (let k = 1; k <= 10; k++) stars += p.stages[(w.n - 1) * 10 + k]?.stars || 0;
  setScene(w.scene, { calm: true });
  app.innerHTML = `<div class="map">
    <div class="topbar"><button class="btn-icon" id="back">◀</button><h2>${w.emoji} ${w.name}</h2><span class="pill">⭐ ${stars}/30</span>${MusicBtn.html('mini nosnd')}</div>
    <div class="world-tabs">${WORLDS.map(x => `<button class="wtab ${x.n === w.n ? 'on' : ''} ${worldOpen(x.n) ? '' : 'locked'}" data-w="${x.n}">${worldOpen(x.n) ? x.emoji : '🔒'}<small>${x.n}</small></button>`).join('')}</div>
    <div class="world-info glass"><button class="btn small lesson-btn" id="lesson">📖 오목 교실</button> 배울 기술: <b>${w.skill}</b>${(p.bosses || []).includes(w.n) ? ` · 보스 친구 ${foeFace(stageInfo(w.n * 10).foe)}` : ''}</div>
    ${worldOpen(w.n) ? `<div class="path">${Array.from({ length: 10 }, (_, i) => {
      const n = (w.n - 1) * 10 + i + 1, info = stageInfo(n), st = p.stages[n]?.stars || 0, ok = stagePlayable(p, n);
      return `<button class="node ${info.boss ? 'boss' : ''} ${ok ? '' : 'locked'} ${n === nx ? 'next' : ''}" data-n="${n}" style="--i:${i}">
        <span class="node-emoji">${ok ? foeFace(info.foe) : '🔒'}</span><span class="node-n">${n}</span><span class="node-type">${info.typeIcon}</span>
        <span class="node-stars">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span></button>`;
    }).join('')}</div>
    ${!stageCleared(p, w.n * 10) ? `<button class="btn skip" id="skip">👑 실력 확인: 보스 ${foeFace(stageInfo(w.n * 10).foe)}에게 바로 도전 (이기면 월드 통과)</button>` : ''}`
    : `<div class="locked-world glass">🔒 앞 월드의 보스를 이기면 열려요!</div>`}
  </div>`;
  $('#back').onclick = () => go('home');
  app.onclick = e => {
    const t = e.target.closest('[data-w]');
    if (t) { if (!worldOpen(+t.dataset.w)) { toast('🔒 앞 월드의 보스를 이기면 열려요!'); return; } mapWorld = +t.dataset.w; go('map'); return; }
    const nd = e.target.closest('[data-n]');
    if (nd) { const n = +nd.dataset.n; if (!stagePlayable(p, n)) { toast('🔒 앞 단계를 먼저 깨요!'); return; } stageModal(n); }
  };
  if ($('#skip')) $('#skip').onclick = () => stageModal(w.n * 10, true);
  if ($('#lesson')) $('#lesson').onclick = e => { e.stopPropagation(); showLesson(w.n); };
};

// 오목 교실: 그림 + 설명을 한 장씩 넘겨 본다
function showLesson(wn) {
  const pages = LESSONS[wn] || []; if (!pages.length) return Promise.resolve();
  const w = WORLDS[wn - 1];
  let k = 0;
  const m = modal(`<div class="lesson"><div class="lesson-top"><span class="lesson-guide">${guideFace('base')}</span><div><small>${w.emoji} ${esc(w.name)} · 오목 교실</small><h2 id="ls-t"></h2></div></div>
    <div id="ls-d"></div><p class="lesson-text" id="ls-x"></p>
    <div class="row"><button class="btn" id="ls-prev">◀</button><span id="ls-k"></span><button class="btn primary" id="ls-next"></button></div></div>`, { dismiss: false, cls: 'wide' });
  const show = () => {
    const pg = pages[k];
    $('#ls-t', m.el).textContent = pg.t;
    $('#ls-d', m.el).innerHTML = pg.d ? lessonBoard(pg.d) : '';
    $('#ls-x', m.el).innerHTML = pg.x;
    $('#ls-k', m.el).textContent = pages.length > 1 ? `${k + 1} / ${pages.length}` : '';
    $('#ls-prev', m.el).style.visibility = k ? 'visible' : 'hidden';
    $('#ls-next', m.el).textContent = k < pages.length - 1 ? '다음 ▶' : '알겠어!';
  };
  $('#ls-prev', m.el).onclick = () => { if (k > 0) { k--; show(); } };
  $('#ls-next', m.el).onclick = () => { if (k < pages.length - 1) { k++; sound.play('select'); show(); } else { sound.play('confirm'); m.close('ok'); } };
  show();
  return m.done;
}

// 처음 만나는 월드·종류·보스 규칙이면 설명 창을 보여 준다
function needsIntro(n) {
  const p = P(), info = stageInfo(n), wn = info.world.n;
  if (info.boss || !(p.lessons || []).includes(wn)) return true;
  if (['normal', 'mission'].includes(info.type)) return false;
  for (let k = 1; k <= 100; k++) if (k !== n && p.stages[k]?.stars > 0 && stageInfo(k).type === info.type) return false;
  return true;
}
let stageOpen = false;
async function stageModal(n, skip) {
  if (stageOpen) return; stageOpen = true;
  try { await stageModalIn(n, skip); } finally { stageOpen = false; }
}
async function stageModalIn(n, skip) {
  $$('.levelup').forEach(e => e.remove()); // 레벨 업 카드가 교실·단계 창을 덮지 않게
  const p0 = P(), wn0 = Math.ceil(n / 10);
  if (!(p0.lessons || []).includes(wn0) && LESSONS[wn0]) { await showLesson(wn0); p0.lessons = [...(p0.lessons || []), wn0]; save(); }
  const p = P(), info = stageInfo(n), st = p.stages[n]?.stars || 0, L = limitsFor(n);
  const pers = { calm: '느긋함', diag: '대각선 좋아함', defense: '수비형', attack: '공격형', tricky: '변칙형', wall: '철벽 수비형', reader: '수읽기형', perfect: '완벽형', balanced: '균형형' }[info.foe.personality];
  const helper = (p.stageLoss?.[n] || 0) >= 3;
  const md = modal(`<div class="stage-head ${info.boss ? 'is-boss' : ''}"><span class="foe-big">${foeFace(info.foe)}</span><div><h2>${n}단계 ${info.typeIcon} ${info.typeName}</h2><p>상대: <b>${esc(info.foe.name)}</b> (${pers})<span class="st-now"> · ${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span></p></div></div>
    ${info.rule ? `<ul class="mis-top"><li>⭐ 이기기</li><li>⭐⭐ 무르기·힌트 없이 이기기</li><li>⭐⭐⭐ <b>${esc(info.missionText)}</b></li></ul>${ruleCard(info.rule)}` : ''}
    <ul class="stage-rules">
      <li>⭐ 이기기</li><li>⭐⭐ 무르기·힌트 없이 이기기</li><li>⭐⭐⭐ 미션: ${esc(info.missionText)}</li>
      ${info.type === 'white' ? '<li class="x">⚪ 이번엔 내가 백(나중에 둠)!</li>' : ''}${info.speed ? `<li class="x">⏱️ 한 수 ${info.speed}초 안에!</li>` : ''}
      ${info.type === 'rocks' ? '<li class="x">🪨 바위 칸에는 아무도 못 둬요</li>' : ''}${info.type === 'setup' ? '<li class="x">🧩 돌 몇 개가 미리 놓여 있어요</li>' : ''}
      <li>↩ 무르기 ${L.undo < 0 ? '마음껏' : L.undo + '번'} · 💡 힌트 ${L.hint}번</li>
    </ul>
    ${sizeSeg(mySize(p))}
    <p class="cur-stars">지금 별: ${'★'.repeat(st)}${'☆'.repeat(3 - st)}</p>
    ${skip ? '<p class="hint-text">보스를 이기면 이 월드의 모든 단계가 열려요!</p>' : ''}
    <div class="row">${helper ? `<button class="btn" data-v="helper">${guideFace('base')} 도우미 켜고 하기</button>` : ''}<button class="btn" data-v="no">닫기</button><button class="btn primary big" data-v="go">시작! ▶</button></div>`);
  onSize(md.el);
  const v = await md.done;
  if (v === 'go' || v === 'helper') startAI(n, { skip, helper: v === 'helper' });
}

// ---------------- 대국 화면
let G = null, view = null, gctx = null;
// 판 크기는 사람마다 마지막에 고른 것을 기억한다(모험·둘이 하기·온라인이 함께 쓴다)
const mySize = p => sizeOf(p.boardSize);
const sizeSeg = size => `<div class="field sz-field">판 크기<div class="seg" data-size>${SIZES.map(s => `<button class="${s === size ? 'on' : ''}" data-s="${s}">${s}×${s}</button>`).join('')}</div></div>`;
function onSize(root, set) {
  const el = $('[data-size]', root); if (!el) return;
  el.onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; const s = sizeOf(b.dataset.s); $$('button', el).forEach(x => x.classList.toggle('on', x === b)); P().boardSize = s; save(); set?.(s); };
}
function startAI(n, opt = {}) {
  const p = P(), info = stageInfo(n, mySize(p)), L = limitsFor(n);
  const { rocks, pre } = stageSetup(info, rng32(n * 7919 + 13));
  const hc = info.playerColor, ac = 3 - hc;
  const loss = p.stageLoss?.[n] || 0;
  const ease = n <= 10 ? (loss >= 3 ? 1.2 : loss >= 2 ? 0.6 : 0) : 0; // 새싹 숲에서만 몰래 살짝 쉽게
  const players = { [hc]: { kind: 'human', name: p.name, avatar: p.avatar, photo: myPhoto(p), profile: p }, [ac]: { kind: 'ai', name: info.foe.name, avatar: info.foe.emoji, img: info.foe.img } };
  const g = new Game({ mode: 'ai', size: info.size, rocks, pre, players, stage: n, personality: info.foe.personality, ease,
    rule: info.rule ? { kind: info.rule, seed: n * 31 + ((Math.random() * 1000) | 0) } : null,
    speed: info.speed, undoMax: L.undo, hintMax: Math.max(L.hint, opt.helper ? 1 : 0) });
  startGame(g, { mode: 'ai', info, helper: opt.helper, skip: opt.skip, sceneId: info.scene || (p.stats.games < 3 ? 'spring' : pickScene(p)), warn: !S.settings.warn ? 0 : (opt.helper || n <= 20) ? 2 : n <= 40 ? 1 : 0 });
}
function startLocal(cfg) {
  const p = P();
  cfg.startR = cfg.ranked ? { 1: cfg.black.profile.rating.r, 2: cfg.white.profile.rating.r } : null;
  const players = { 1: { kind: 'human', ...cfg.black }, 2: { kind: 'human', ...cfg.white } };
  const g = new Game({ mode: 'local', size: cfg.size, players, undoMax: -1, hintMax: 0, speed: cfg.speed || 0, magic: !!cfg.magic });
  startGame(g, { mode: 'local', cfg, sceneId: pickScene(p), warn: false });
}

function startGame(g, ctx) {
  if (gctx?.mode === 'online' && ctx.mode !== 'online' && online.game) online.leaveGame(); // 온라인 판을 두고 떠나면 친구에게 바로 알린다
  G?.destroy();
  g.t0 = Date.now();
  G = g; gctx = ctx; go('game');
}
SCREENS.game = () => {
  const g = G, ctx = gctx, p = P();
  const sc = setScene(ctx.sceneId);
  const st = p.stats; st.scenes = st.scenes || []; if (!st.scenes.includes(sc.id)) { st.scenes.push(sc.id); save(); }
  sound.bgm(ctx.info?.boss ? 'boss' : ctx.mode === 'online' ? 'duel' : sc.bgm);
  if (ctx.mode !== 'online') online.setStatus(S.settings.noInvites ? 'busy' : 'adventure'); // 모험·둘이 하기 중에도 신청은 받는다
  playT0 = Date.now();
  const pl = c => g.players[c];
  const info = ctx.info;
  const label = ctx.mode === 'ai' ? `${info.n}단계 ${info.typeIcon} ${info.typeName}` : ctx.mode === 'local' ? ctx.cfg.magic ? '✨ 마법 오목' : `👫 둘이 하기${ctx.cfg.ranked ? ' · 🏅 랭크전' : ''}` : `🌐 ${ctx.og.mode === 'rank' ? '🏅 랭크전' : '🕊️ 친선전'}`;
  const sub = ctx.mode === 'ai' ? `${info.rule ? `<b class="rule-chip">${ruleTitle(info.rule)}</b> ` : ''}미션<span class="mis-t">: ${esc(info.missionText)}</span> <span id="mis"></span>` : ctx.cfg?.magic ? '마법을 쓴 차례에는 다섯을 못 만들어요' : `무대: ${sc.name}`;
  app.innerHTML = `<div class="game" id="game">
    <div class="hud"><button class="btn-icon" id="exit">◀</button><div class="hud-mid"><b>${label}</b><small>${sub}</small></div>${MusicBtn.html('mini nosnd', 'id="mute"')}</div>
    <div class="players">${[1, 2].map(c => `<div class="pl" data-c="${c}"><span class="av">${plFace(pl(c))}</span><span class="nm">${esc(pl(c).name)}</span>
      <span class="sdot ${c === 1 ? 'black' : 'white'}"></span><span class="timer"></span><div class="bubble"></div></div>`).join('<div class="vs">VS</div>')}</div>
    <div class="turn-msg" id="turnmsg"></div>
    <div class="board-area"><div class="board-wrap" id="bw"></div></div>
    ${ctx.mode === 'ai' ? `<div class="foe ${info.boss ? 'boss' : ''}" id="foe"><div class="foe-say"></div><span class="foe-face">${foeFace(info.foe)}</span></div>` : ''}
    <div class="tip" id="tip"></div>
    <button class="btn primary put nosnd" id="put" hidden>여기에 두기</button>
    ${ctx.cfg?.magic ? `<div class="spells" id="spells">${SPELLS.map(k => `<button class="spell nosnd" data-sp="${k}">${spellIcon(k)}<b>${SPELL_NAME[k]}</b></button>`).join('')}</div>` : ''}
    <div class="controls">
      ${ctx.mode !== 'online' ? '<button class="btn ctl" id="undo">↩ 무르기 <small></small></button>' : '<button class="btn ctl" id="emo">😀 말하기</button>'}
      ${ctx.mode === 'ai' ? '<button class="btn ctl" id="hint">💡 힌트 <small></small></button>' : ''}
      <button class="btn ctl" id="resign">🏳️ ${ctx.mode === 'ai' ? '포기' : '기권'}</button>
    </div>
    <div class="stage-fx" id="sfx"></div></div>`;
  view = new BoardView($('#bw'), { onCell: (x, y) => onCell(x, y), colorToMove: () => g.turn });
  view.setSkins(p.equip.stone, p.equip.board);
  view.canAim = () => g.canHumanMove();
  view.onAim = on => { $('#put').hidden = !on; $('#tip').style.visibility = on ? 'hidden' : ''; if (on) layoutSides(ctx); };
  $('#put').onclick = () => { view.putAimed(); const c = $('.controls'); c.style.pointerEvents = 'none'; setTimeout(() => { c.style.pointerEvents = ''; }, 500); }; // 단추가 사라진 자리의 무르기·포기가 이어 눌리지 않게
  view.rule = g.ruleState; view.spells = g.spells;
  view.setBoard(g.b);
  const placeSides = () => layoutSides(ctx);
  const sideRO = new ResizeObserver(placeSides); sideRO.observe($('#bw')); requestAnimationFrame(placeSides);
  cleanups.push(() => sideRO.disconnect());
  cleanups.push(() => { view.destroy(); playMs += Date.now() - playT0; });
  $('#exit').onclick = exitGame;
  if ($('#undo')) $('#undo').onclick = () => { endSpell(); if (g.undo()) { view.calmDown(); $$('.float-text').forEach(e => e.remove()); warnAt = -1; view.setHL({}); view.draw(); refreshWarn(); } };
  if ($('#spells')) $('#spells').onclick = e => { const b = e.target.closest('[data-sp]'); if (b) startSpell(b.dataset.sp); };
  spellNow = null;
  if ($('#hint')) $('#hint').onclick = async () => {
    $('#hint').disabled = true; const h = await g.hint(); if (!h || G !== g) return;
    // 자리를 알려 주지 않고 "이걸 잘 봐!" — 빛나는 돌 줄이나 노란 네모
    view.setHL({ ...view.hl, look: h.look }); tip(`${guideFace('pat')} ${esc(h.reason)}`, 4200); sound.play('select');
  };
  if ($('#emo')) $('#emo').onclick = emoteMenu;
  $('#resign').onclick = async () => {
    if (g.over) return;
    if (await confirmBox(ctx.mode === 'ai' ? '이번 판을 포기할까요?' : '기권할까요?', '포기', '계속하기')) {
      if (ctx.mode === 'local') g.resign(g.turn);
      else { const hc = ctx.mode === 'online' ? ctx.og.myColor : g.humanColor(); if (ctx.mode === 'online') online.send({ t: 'rs' }); g.resign(hc); }
    }
  };
  g.on('forbidden', f => { sound.play('error', { vol: 0.5 }); tip(`${guideFace('wow')} ${WHY[f.why] || WHY.ban}`, 2400, 'warn'); });
  g.on('spell', onSpell);
  g.on('update', refreshHud).on('move', onMove).on('thinking', on => setThinking(on)).on('timer', onTimer).on('timeout', onTimeout).on('end', onEnd);
  if (ctx.mode === 'online') setupOnlineGame();
  refreshHud();
  // 시작 연출. 끝나기 전에는 돌이 놓이지 않는다
  if (info?.boss) sound.play('boss'); else sound.start();
  let lead = 900;
  if (info?.boss) { bossIn(info); lead = 1500; }
  else banner(ctx.mode === 'ai' ? `${foeFace(info.foe)} ${esc(info.foe.name)} 등장!` : `${esc(pl(1).name)} ⚫ vs ⚪ ${esc(pl(2).name)}`);
  setTimeout(() => {
    if (G !== g || g.over) return;
    g.start();
    if (ctx.mode === 'online') online.attach();
    if (ctx.mode === 'ai') { foeSay(FOE_HELLO[info.world.n - 1], 2600); tip(`${guideFace('pat')} ${info.rule ? RULE_TIP[info.rule] : WORLD_TIPS[info.world.n]}`, 4200); }
    if (ctx.cfg?.magic) tip(`${guideFace('pat')} 마법은 저마다 한 번씩! 마법 하나 쓰고 돌도 놓아요`, 4200);
  }, lead);
};
// ---------------- 판 둘레: 상대 얼굴과 느리의 한마디. 판과 이름을 가리지 않는 빈자리에 놓는다
function layoutSides(ctx) {
  const box = $('#game'), foe = $('#foe'), tp = $('#tip'); if (!box || !view) return;
  // 칸이 작은 휴대폰 세로: 판을 조금 올려 '여기에 두기' 자리를 판 아래에 비워 둔다
  { const ar = $('.board-area'); ar.style.paddingBottom = ''; const r = ar.getBoundingClientRect(), v = view.cv.getBoundingClientRect(), gap = r.height - v.height;
    if (view.tiny() && getComputedStyle(box).display !== 'grid' && v.left < 190 && gap / 2 < 58 && gap >= 62) ar.style.paddingBottom = 2 * (60 - gap / 2) + 'px'; }
  const o = box.getBoundingClientRect(), b = view.cv.getBoundingClientRect(), area = $('.board-area').getBoundingClientRect();
  const up = b.top - area.top, down = area.bottom - b.bottom, side = b.left;
  const put = (el, x, y, w) => { el.style.left = x - o.left + 'px'; el.style.top = y - o.top + 'px'; el.style.width = w + 'px'; };
  // '여기에 두기' 단추: 안내와 같은 자리. 판 아래가 좁은 휴대폰에서는 아래 단추 줄 위에 겹친다
  const putBtn = (x, y, w, max = 260) => { const k = Math.min(w, max); put($('#put'), x + (w - k) / 2, y, k); };
  const wide = side >= 190;
  if (getComputedStyle(box).display === 'grid') { // 휴대폰 가로: 왼쪽 기둥 아래에 상대, 오른쪽 기둥 가운데에 안내
    const l = $('.players').getBoundingClientRect(), c = $('.controls').getBoundingClientRect(), m = $('#turnmsg').getBoundingClientRect();
    if (foe) {
      const sz = Math.min(170, l.width - 10, o.bottom - l.bottom - 62);
      foe.hidden = sz < 60; foe.className = foe.className.replace(/ ?(wide|phone-side)/g, '') + ' phone-side';
      foe.style.setProperty('--fs', sz + 'px'); put(foe, l.left, o.bottom - sz - 2, l.width);
    }
    tp.className = 'tip side phone-side'; put(tp, c.left, Math.max(m.bottom, m.top + 26) + 8, c.width); putBtn(c.left, Math.max(m.bottom, m.top + 26) + 8, c.width);
    return;
  }
  if (foe) {
    foe.classList.remove('phone-side');
    const sz = wide ? Math.min(190, side - 40) : Math.min(124, up + 6);
    foe.hidden = !wide && up < 62; foe.classList.toggle('wide', wide);
    foe.style.setProperty('--fs', sz + 'px');
    if (wide) put(foe, b.left - sz - 24, b.bottom - sz - 90, sz); else put(foe, b.right - sz - 10, b.top - sz + 6, sz);
  }
  if (wide) { put(tp, b.right + 16, b.top + b.height * 0.32, Math.min(250, side - 28)); putBtn(b.right + 16, b.top + b.height * 0.32, Math.min(250, side - 28)); tp.className = 'tip side'; }
  else if (down >= 46) { put(tp, b.left, b.bottom + 7, b.width); if (down >= 58) putBtn(b.left, b.bottom + 7, b.width); tp.className = 'tip'; }
  else { const m = $('#turnmsg').getBoundingClientRect(); put(tp, area.left + 4, m.top - 4, area.width - 8); tp.className = 'tip'; }
  if (!wide && down < 58) { const c = $('.controls').getBoundingClientRect(); putBtn(c.left, c.bottom - 52, c.width, 999); }
}
function tip(html, ms = 2600, cls = '') {
  const el = $('#tip'); if (!el) return;
  clearTimeout(el._t); el.innerHTML = `<div class="${cls}">${html}</div>`;
  el._t = setTimeout(() => { el.innerHTML = ''; }, ms);
}
const RULE_TIP = { acorn: '점선 자리에 도토리가 떨어져요', ink: '점선 안에 먹물이 덮여요. 돌을 기억해요', jelly: '젤리에 두면 화살표 쪽으로 한 칸 미끄러져요' };
const WHY = { ban: '✕ 자리는 쌍삼(3-3)이라 둘 수 없어요', acorn: '도토리가 있는 칸은 잠깐 못 둬요', ink: '먹물 속에는 아무도 못 둬요', ice: '얼어 있는 칸이에요', five: '마법을 쓴 차례에는 다섯을 못 만들어요. 다음 차례에!' };
const FOE_HELLO = ['같이 놀자! 살살 둘게', '바다에서 온 솜씨를 보여 줄게', '달콤하게 이겨 볼까?', '하늘 위에서 다 보여!', '정글에서는 내가 빨라', '뜨겁게 붙어 보자!', '깊이 생각하고 둘게', '차분하게, 하나씩 막을 거야', '몇 수 뒤까지 보고 있어', '별빛 우주까지 왔구나. 멋진데!'];
const FOE_SAY = { four: ['이건 어때?', '자, 네 개!'], block: ['휴, 막았다!', '그건 안 되지!'], startle: ['앗, 셋이다!', '어? 언제 이었지?'], shock: ['어어, 큰일이다!', '잠깐, 잠깐만!'], sad: ['들켰네…', '잘 막는구나'], win: ['좋은 승부였어!', '재밌었다! 또 하자'], lose: ['와, 졌다! 멋진걸', '대단해! 짝짝짝'] };
const pickOf = a => a[(Math.random() * a.length) | 0];
function foeSay(text, ms = 1900) {
  const el = $('#foe'); if (!el || el.hidden) return;
  const b = $('.foe-say', el); b.textContent = text; b.classList.add('show'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('show'), ms);
}
// 상대의 몸짓: think·startle·shock·proud·sad·clap·bow
function foeMood(m, say, ms = 1500) {
  const el = $('#foe'); if (!el) return;
  const f = $('.foe-face', el); f.className = 'foe-face'; void f.offsetWidth; f.className = 'foe-face m-' + m;
  clearTimeout(f._t); if (ms) f._t = setTimeout(() => { f.className = 'foe-face'; }, ms);
  if (say) foeSay(pickOf(FOE_SAY[say]));
}
// 보스 등장: 크게 내려앉고 판이 살짝 흔들린다
function bossIn(info) {
  const d = document.createElement('div'); d.className = 'boss-in';
  d.innerHTML = `<span>${foeFace(info.foe)}</span><b>보스 ${esc(info.foe.name)}</b>${info.rule ? `<small>${ruleTitle(info.rule)}</small>` : ''}<small class="bi-mis">🎯 미션: ${esc(info.missionText)}</small>`;
  $('#sfx')?.appendChild(d); setTimeout(() => shake($('.board-area'), 180), 330); setTimeout(() => d.remove(), 1500);
}
function banner(text, cls = '') {
  const b = document.createElement('div'); b.className = 'banner ' + cls; b.innerHTML = text;
  $('#sfx')?.appendChild(b); setTimeout(() => b.remove(), 2000);
}
function humanColor() { return gctx.mode === 'online' ? gctx.og.myColor : G.humanColor(); }
function onCell(x, y) {
  const g = G; if (!g || g.over) return;
  if (gctx.mode === 'online' && g.turn !== gctx.og.myColor) { toast('친구 차례예요'); return; }
  if (!g.isHuman(g.turn)) return;
  g.humanCell(x, y);
}
const SPELL_NAME = { wind: '바람', shield: '방패', ice: '얼음' };
const SPELL_ASK = { wind: '옮길 내 돌을 눌러요', shield: '지킬 내 돌을 눌러요', ice: '얼릴 빈 칸을 눌러요' };
let spellNow = null;
function endSpell() { spellNow = null; if (view) { view.onPick = null; view.marks = null; view.draw(); } $$('.spell').forEach(b => b.classList.remove('on')); }
function startSpell(k) {
  const g = G; if (!g?.spells || !g.canHumanMove()) return;
  if (spellNow === k) { endSpell(); tip('마법을 거뒀어요', 1200); return; }
  if (!canCast(g.spells, g.turn, k)) { sound.play('error', { vol: 0.5 }); tip(g.spells.cast ? '한 차례에 마법은 하나! 이제 돌을 놓아요' : `${josa(SPELL_NAME[k], "은", "는")} 이번 판에 벌써 썼어요`, 2000, 'warn'); return; }
  endSpell(); spellNow = k; sound.play('select');
  $(`.spell[data-sp="${k}"]`)?.classList.add('on');
  const mine = g.b.moves.filter(m => m[2] === g.turn).map(m => [m[0], m[1]]);
  const cells = k === 'wind' ? mine.filter(f => windTargets(g.spells, g.b, g.turn, f).length) : k === 'shield' ? mine : [];
  if (k !== 'ice' && !cells.length) { endSpell(); tip('먼저 내 돌을 놓아야 쓸 수 있어요', 2000, 'warn'); return; }
  const rgb = { wind: '58,134,184', shield: '47,158,107', ice: '74,156,194' }[k];
  view.marks = { rgb, cells }; view.kick();
  tip(`${SPELL_ASK[k]}`, 6000);
  let from = null;
  view.onPick = (x, y) => {
    const hit = view.marks.cells.some(c => c[0] === x && c[1] === y);
    if (k === 'wind' && !from) { if (!hit) { tip('반짝이는 내 돌을 눌러요', 2000, 'warn'); return; } from = [x, y]; view.marks = { rgb, cells: windTargets(g.spells, g.b, g.turn, from) }; view.kick(); sound.play('select'); tip('어디로 옮길까요? 반짝이는 칸을 눌러요', 6000); return; }
    if (k === 'wind' && !hit) { endSpell(); startSpell('wind'); return; }
    const why = k === 'wind' ? g.cast('wind', from, [x, y]) : g.cast(k, [x, y]);
    if (why) { sound.play('error', { vol: 0.5 }); tip({ shield: '방패 둘레라 얼릴 수 없어요', full: '빈 칸을 골라요', notmine: '내 돌을 골라요' }[why] || WHY[why] || '거기에는 쓸 수 없어요', 2200, 'warn'); }
  };
}
function onSpell(m) {
  const melt = thawed(view.spells, G.spells);
  endSpell(); view.spells = G.spells; view.hl = {};
  if (m.kind === 'wind') { view.drop(m.to[0], m.to[1], { from: m.from }); sound.play('drop', { vol: 0.5 }); view.fx.play('wind', { x: m.to[0], y: m.to[1], from: m.from }); fxAtCell(m.to[0], m.to[1], '휘잉!', '#bfe6ff'); }
  if (m.kind === 'shield') { sound.play('block', { vol: 0.6 }); view.fx.play('shield', { x: m.from[0], y: m.from[1] }); fxAtCell(m.from[0], m.from[1], '방패!', '#b9f2d2'); }
  if (m.kind === 'ice') { sound.play('confirm', { vol: 0.5 }); view.fx.play('ice', { x: m.from[0], y: m.from[1] }); fxAtCell(m.from[0], m.from[1], '꽁꽁!', '#d6f1ff'); }
  if (melt.length) view.fx.play('thaw', { cells: melt }, { delay: 200 });
  view.kick(); warnAt = -1;
  tip('이제 돌을 하나 놓아요', 2600);
}
function onMove(m) {
  const g = G, p = P();
  const sk = STONES.find(s => s.id === p.equip.stone) || STONES[0];
  const mine = gctx.mode === 'local' || m.c === humanColor();
  const was = view.rule, melt = thawed(view.spells, g.spells), hit = m.blocked4 ? blockedFour(g.b, m.x, m.y, m.c) : null;
  endSpell();
  view.drop(m.x, m.y, { from: m.from, slam: hit?.full });
  sound.stone(sk.snd, gctx.mode === 'local' ? m.c === 1 : mine);
  if (m.from) { sound.play('drop', { vol: 0.7 }); fxAtCell(m.x, m.y, '미끌!', '#ffd1e0'); }
  view.hl = {};
  const hid = inInk(g.ruleState, m.x, m.y);
  // 내 줄이 막히지 않고 자라면 둘 도, 셋 미, 넷 솔로 오르고 빛이 한 번 지나간다
  const line = mine ? (lineStones(g.b, m.x, m.y, m.c, 1).map(l => l.some(q => q[0] === m.x && q[1] === m.y) ? l : [...l, [m.x, m.y]]).sort((a, b) => b.length - a.length)[0] || []) : [];
  if (m.blocked4) { sound.play('block', { vol: 0.9 }); if (mine) fxAtCell(m.x, m.y, hit && !hit.full ? '🛡️ 한쪽을 막았어요' : '🛡️ 막았다!', '#4cc9f0'); }
  else if (m.summary.fours >= 1 && !m.summary.five) { sound.play('four', { vol: 0.6 }); if (mine && m.summary.double) fxAtCell(m.x, m.y, '🎯 양쪽 공격!', '#ffd166'); }
  if (line.length >= 2 && line.length <= 4 && !m.summary.five) {
    [523, 659, 784].slice(0, line.length - 1).forEach((f, i) => sound.tone(f, 0.09, 0.22, 'triangle', 0, 0.05 + i * 0.07));
    if (line.length >= 3) view.glow(line.sort((a, b) => a[0] - b[0] || a[1] - b[1]), line.length >= 4);
  }
  // 상대의 표정
  if (gctx.mode === 'ai' && !m.summary.five) {
    if (mine) { if (m.blocked4) foeMood('sad', 'sad'); else if (m.summary.fours || m.summary.open4) foeMood('shock', 'shock'); else if (m.summary.o3) foeMood('startle', 'startle'); }
    else if (m.blocked4) foeMood('proud', 'block'); else if (m.summary.fours) foeMood('proud', 'four');
  }
  // 보스 규칙
  view.fall = 0;
  if (!m.summary.five) moveScenes(m, hit, bossScenes(was, g.ruleState, m, m.from), melt, mine);
  view.rule = g.ruleState; view.spells = g.spells;
  if (g.ruleState?.fell) {
    sound.play('drop', { vol: 0.5 });
    tip(`${guideFace('wow')} ${g.ruleState.kind === 'ink' ? '먹물이다! 가려진 돌을 떠올려 봐요' : '쿵! 도토리 칸은 둘 다 한 번씩 못 둬요'}`, 2600);
  } else if (g.ruleState?.warn && !g.warned) { g.warned = true; tip(`${guideFace('pat')} ${RULE_TIP[g.ruleState.kind]}`, 3000); }
  if (gctx.mode === 'online' && !m.remote && m.c === gctx.og.myColor) online.send({ t: 'mv', n: g.b.moves.length, x: m.x, y: m.y });
  if (hid) view.kick();
}
// 이 수에 딸린 큰 장면. 보기만 하는 것이라 수 처리·차례 시계·온라인 자료는 기다리지 않는다
function moveScenes(m, hit, boss, melt, mine) {
  const L = hit?.full ? hit.lines[0] : null;
  if (L) {
    const hidden = hit.lines.some(l => l.stones.some(([x, y]) => inInk(G.ruleState, x, y))); // 먹물에 가린 줄은 티 내지 않는다
    view.fx.play('strike', { x: m.x, y: m.y, at: m.from ? 165 : 95, fall: !m.from, mine, dir: hidden ? [1, 0] : L.dir, stones: hidden ? [] : hit.lines.flatMap(l => l.stones) });
    if (mine && !calm()) try { navigator.vibrate?.(25); } catch (e) {}
  }
  for (const [name, d] of boss) {
    const land = view.fx.play(name, d, { delay: L && name !== 'jelly' && name !== 'jellystop' ? 340 : 0 });
    if (name === 'acorn' || name === 'ink') view.fall = land;
  }
  if (melt.length) view.fx.play('thaw', { cells: melt });
}
function fxAtCell(x, y, text, color) {
  const r = view.cv.getBoundingClientRect();
  floatText(text, r.left + (x + 0.5) * view.cell, r.top + (y + 0.5) * view.cell - 20, color);
}
let warnAt = -1;
// 위험 알림: 1~20단계는 위험한 상대 돌 줄을 빛내 주고(막을 자리는 스스로 찾기), 21~40단계는 느리가 말로만, 41단계부터는 없음
let lastTip = '';
function threatLines(cells, opp, min) {
  const seen = new Set(), out = [];
  for (const [x, y] of cells) for (const line of lineStones(G.b, x, y, opp, min).slice(0, 1)) {
    const k = line.map(p => p.join(',')).join(';');
    if (line.some(([a, c]) => inInk(G.ruleState, a, c))) continue; // 먹물에 가린 돌은 알려 주지 않는다
    if (!seen.has(k)) { seen.add(k); out.push(line); }
  }
  return out;
}
function refreshWarn() {
  const g = G; if (!g || g.over) return;
  if (warnAt === g.b.moves.length && warnTurn === g.turn) return;
  warnAt = g.b.moves.length; warnTurn = g.turn;
  const hl = { ...view.hl, ban: g.bans(), warnLook: null };
  if (gctx.mode === 'ai' && gctx.warn && g.isHuman(g.turn)) {
    const d = g.dangers(g.turn), opp = 3 - g.turn;
    if (gctx.warn >= 2) {
      const L4 = d.danger.length ? threatLines(d.danger, opp, 4) : [], L3 = !L4.length && d.warn.length ? threatLines(d.warn, opp, 3) : [];
      if (L4.length) {
        hl.warnLook = { lines: L4, tone: 'theirs', strong: true };
        sound.play('warn', { vol: 0.6 }); tip(`${guideFace('wow')} 위험해! 빨갛게 빛나는 상대 돌 4개를 잘 봐`, 2600, 'warn');
      } else if (L3.length) {
        hl.warnLook = { lines: L3, tone: 'theirs' };
        if (lastTip !== 'w' + warnAt) { lastTip = 'w' + warnAt; tip(`${guideFace('pat')} 빛나는 상대 돌 3개를 잘 봐! 양쪽이 열려 있어`, 2600, 'warn'); }
      }
    } else if (d.danger.length) { sound.play('warn', { vol: 0.5 }); tip(`${guideFace('wow')} 상대가 4개를 만들었어! 막을 곳을 찾아봐`, 2600, 'warn'); }
    else if (d.warn.length) tip(`${guideFace('pat')} 상대의 열린 3이 보여. 그냥 두면 큰일 나!`, 2600, 'warn');
  }
  view.setHL(hl);
}
function refreshHud() {
  const g = G; if (!g || cur !== 'game') return;
  $$('.pl').forEach(el => el.classList.toggle('turn', +el.dataset.c === g.turn && !g.over));
  const tm = $('#turnmsg');
  if (tm) {
    if (g.over) tm.textContent = '';
    else if (gctx.mode === 'local') tm.textContent = `${g.turn === 1 ? '⚫' : '⚪'} ${g.players[g.turn].name} 차례`;
    else tm.textContent = g.isHuman(g.turn) ? `${g.turn === 1 ? '⚫' : '⚪'} 내 차례!` : `${g.players[g.turn].name} 차례…`;
  }
  view.rule = g.ruleState; view.spells = g.spells;
  const mi = $('#mis');
  if (mi) { const q = missionNow(gctx.info.mission, g.stats(humanColor())); mi.textContent = q.text; mi.className = q.done ? 'done' : q.over ? 'over' : ''; }
  $$('.spell').forEach(b => { b.classList.toggle('used', !!g.spells?.used[g.turn][b.dataset.sp]); b.disabled = g.over; });
  const u = $('#undo'), h = $('#hint');
  if (u) { u.disabled = !g.canUndo(); u.querySelector('small').textContent = g.undoMax < 0 ? '' : `${Math.max(0, g.undoMax - g.undoUsed)}`; }
  if (h) { h.disabled = !g.canHint(); h.querySelector('small').textContent = `${Math.max(0, g.hintMax - g.hintUsed)}`; }
  if ($('#resign')) $('#resign').disabled = g.over;
  refreshWarn();
}
function setThinking(on) {
  const g = G; const c = [1, 2].find(c => g.players[c].kind === 'ai');
  const f = $('#foe .foe-face'); if (f && !/m-(sad|shock|startle)/.test(f.className)) f.className = 'foe-face' + (on ? ' m-think' : '');
  if ($('#foe') && !$('#foe').hidden) return;
  const el = $(`.pl[data-c="${c}"] .bubble`); if (!el) return;
  el.textContent = on ? '음…🤔' : ''; el.classList.toggle('show', on);
}
function onTimer(left, c) {
  const el = $(`.pl[data-c="${c}"] .timer`); if (!el) return;
  $$('.pl .timer').forEach(t => { if (t !== el) t.textContent = ''; });
  el.textContent = left > 0 ? `⏱${left}` : ''; el.classList.toggle('hurry', left <= 5);
  if (left <= 5 && left > 0 && G.isHuman(c)) sound.play('tick', { vol: 0.6 });
}
function onTimeout(c) {
  const g = G;
  if (gctx.mode === 'online') {
    if (c !== gctx.og.myColor) return;
    g.timeouts[c]++;
    if (g.timeouts[c] >= 3) { toast('시간을 3번 넘겨서 졌어요'); online.send({ t: 'rs' }); g.resign(c); return; }
    toast(g.timeouts[c] === 1 ? '⏱️ 시간 초과! 15초 더 줄게요' : '⏱️ 시간 초과! 대신 한 수 둘게요');
    if (g.timeouts[c] === 1) { g.timeLeft = 15; g.startTimerExtra = true; restartTimer(g, 15); } else g.autoMove(c);
    return;
  }
  toast('⏱️ 시간 초과! 대신 한 수 둘게요'); g.autoMove(c);
}
function restartTimer(g, secs) {
  clearInterval(g.timerId); g.timeLeft = secs; const c = g.turn, gen = g.gen;
  g.timerId = setInterval(() => { if (gen !== g.gen || g.over) return clearInterval(g.timerId); g.timeLeft--; g.emit('timer', g.timeLeft, c); if (g.timeLeft <= 0) { clearInterval(g.timerId); g.emit('timeout', c); } }, 1000);
}
async function exitGame() {
  const g = G;
  if (g && !g.over && g.b.moves.length > g.preCount) {
    endSpell();
    if (gctx.mode === 'online') { if (!(await confirmBox('나가면 기권이 돼요. 나갈까요?', '나가기', '계속하기'))) return; online.send({ t: 'rs' }); g.resign(gctx.og.myColor); await wait(300); }
    else if (!(await confirmBox('대국을 그만두고 나갈까요?', '나가기', '계속하기'))) return;
  }
  leaveGameScreen();
}
function leaveGameScreen() {
  const ctx = gctx; G?.destroy(); G = null; setSad(false); sound.duck(false);
  if (ctx?.mode === 'online') { online.leaveGame(); go('lobby'); }
  else if (ctx?.mode === 'local') go('local');
  else go('map');
}

// ---------------- 끝났을 때
async function onEnd(r) {
  const g = G, ctx = gctx, p = P();
  refreshHud(); view.setHL({}); view.locked = true;
  const last = g.b.moves[g.b.moves.length - 1];
  let outcome, winnerName = '';
  if (ctx.mode === 'local') { outcome = r.winner ? 'win' : 'draw'; winnerName = r.winner ? g.players[r.winner].name : ''; }
  else { const hc = humanColor(); outcome = r.winner === 0 ? 'draw' : r.winner === hc ? 'win' : 'lose'; }
  const summary = processResult(g, ctx, outcome, r);
  // 연출: 마지막 돌 → 0.3초 숨 멈춤 → 다섯 돌이 차례로 튀고 → 축하. 화면을 누르면 건너뛴다
  const beat = skipper(), stay = () => G === g;
  view.rule = g.ruleState; $('#tip').innerHTML = ''; foeMood(outcome === 'win' ? 'clap' : outcome === 'lose' ? 'bow' : 'bow', outcome === 'win' ? 'lose' : 'win', 0);
  if (r.line) {
    sound.bgm(null); await beat(300); if (!stay()) return;
    // 별자리가 다 이어진 뒤에 축하한다. 두 번째 판부터는 짧다
    const show = view.setWin(r.line, { sad: outcome === 'lose' });
    await beat(show * (outcome === 'win' ? 0.68 : 0.28)); if (!stay()) return;
  }
  if (outcome === 'win') await celebrate(g, ctx, r, summary, winnerName, beat);
  else if (outcome === 'lose') await sadness(g, ctx, r, summary, beat);
  else { sound.play('confirm'); showPose(r.reason === 'disconnect' ? '📶' : '🙌', r.reason === 'disconnect' ? '연결이 끊겨 끝났어요' : '비겼어요!', 'draw'); await beat(1800); }
  beat.off();
  if (!stay()) return;
  showResult(g, ctx, outcome, summary, winnerName);
  maybeRest(g);
}
// 기다리는 동안 화면을 누르면 그 뒤 연출을 바로 넘긴다
function skipper() {
  let on = false, go = () => {};
  const tap = () => { on = true; go(); };
  const t = setTimeout(() => window.addEventListener('pointerdown', tap), 350);
  const beat = ms => on ? Promise.resolve() : new Promise(r => { const k = setTimeout(r, ms); go = () => { clearTimeout(k); r(); }; });
  beat.off = () => { clearTimeout(t); window.removeEventListener('pointerdown', tap); };
  cleanups.push(beat.off);
  return beat;
}
async function celebrate(g, ctx, r, sm, winnerName, beat) {
  const p = P(), sc = currentScene(), stay = () => G === g;
  const winP = ctx.mode === 'local' ? g.players[r.winner] : { avatar: p.avatar, photo: myPhoto(p), name: p.name, profile: p };
  const eq = winP.profile ? winP.profile.equip : p.equip;
  const eff = EFFECTS.find(e => e.id === eq.effect) || EFFECTS[0];
  sound.bgm(null);
  sound.play('win');
  shake($('.board-area'));
  // 폭죽은 이긴 줄 가운데에서
  const bx = view.cv.getBoundingClientRect(), mid = r.line?.[2];
  burst({ n: mid ? 60 : 110, chars: eff.chars, x: mid ? bx.left + (mid[0] + 0.5) * view.cell : innerWidth / 2, y: mid ? bx.top + (mid[1] + 0.5) * view.cell : innerHeight / 2 });
  const later = (f, ms) => setTimeout(() => { if (stay() && !$('.result-panel')) f(); }, ms);
  later(() => burst({ n: 70, chars: sc.celebrate, x: innerWidth * 0.2, y: innerHeight * 0.5 }), 350);
  later(() => burst({ n: 70, chars: sc.celebrate, x: innerWidth * 0.8, y: innerHeight * 0.5 }), 600);
  later(() => shower(eff.chars || sc.celebrate, 50), 900);
  showPose(plFace(winP), ctx.mode === 'local' ? `${esc(winnerName)} 승리!` : r.reason === 'resign' ? '상대가 기권했어요!' : r.reason === 'disconnect' ? '친구가 나갔어요' : '승리!', 'win ' + (eq.pose || 'jump'));
  if (sm?.stamps) sm.stamps.forEach((s, i) => later(() => stamp(s), 500 + i * 600));
  await beat(r.line ? 1900 : 2300);
}
async function sadness(g, ctx, r, sm, beat) {
  const p = P(), stay = () => G === g;
  sound.bgm(null);
  await beat(300); if (!stay()) return;
  if (S.settings.sadFx) setSad(true);
  sound.play('sad', { vol: 0.7 });
  setTimeout(() => { if (stay()) sound.play('lose', { vol: 0.4 }); }, 900);
  const pose = showPose(avatarOf(p), r.reason === 'resign' ? '다음엔 끝까지 해 보자!' : r.reason === 'disconnect' ? '연결이 끊겨 끝났어요' : '아쉬워요…', 'lose');
  await beat(1100); if (!stay()) return;
  if (pose) { const t = document.createElement('div'); t.className = 'turtle'; t.innerHTML = `<span class="tt">${guideFace('pat')}</span><span class="pat">토닥토닥</span><div class="say">${esc(sm?.cheer || '괜찮아! 다음엔 이길 수 있어!')}</div>`; pose.appendChild(t); }
  await beat(1700);
}
function showPose(avatar, text, cls) {
  const box = $('#sfx'); if (!box) return null;
  box.querySelectorAll('.pose').forEach(e => e.remove());
  const d = document.createElement('div'); d.className = 'pose ' + cls;
  d.innerHTML = `<div class="pose-av">${avatar}${cls.startsWith('lose') ? '<span class="tear">💧</span>' : ''}${cls.includes('v') && cls.startsWith('win') ? '<span class="hand">✌️</span>' : ''}</div><div class="pose-text">${text}</div>`;
  box.appendChild(d);
  // 이긴 다섯 돌을 덮지 않게 판 위쪽 하늘이나 옆 빈자리에 세운다
  const b = view.cv.getBoundingClientRect();
  if (b.left >= 230) { d.style.left = b.left / 2 + 'px'; d.style.top = '42%'; d.style.maxWidth = b.left - 20 + 'px'; d.classList.add('at-side'); }
  else { d.style.top = Math.max(96, b.top * 0.56) + 'px'; if ($('#foe') && !$('#foe').hidden) { d.style.left = '32%'; $('.foe-say')?.classList.remove('show'); } }
  return d;
}

function cheerFor(st, prevMoves) {
  const a = [];
  if (st.blocks4 > 0) a.push(`상대 4를 ${st.blocks4}번이나 막았어! 잘 봤어!`);
  if (st.open3 > 0) a.push(`열린 3을 ${st.open3}번 만들었어. 공격 감각이 좋아!`);
  if (prevMoves && st.myStones > prevMoves) a.push(`이번엔 ${st.myStones}수나 버텼어! 지난번보다 오래 버텼네!`);
  else if (st.myStones >= 15) a.push(`${st.myStones}수나 버텼어! 끈기가 대단해!`);
  a.push('오목 고수들도 처음엔 많이 졌어. 진 판에서 제일 많이 배운단다.');
  a.push('새로운 수를 시도해 봤구나. 그 용기가 멋져!');
  return a[0];
}

function updateCommonStats(p, g, c, outcome, r, ctx) {
  const s = p.stats, gs = g.stats(c);
  s.games++;
  if (r.reason === 'resign' && r.loser === c) s.finishStreak = 0; else s.finishStreak++;
  const prevLoss = s.lossStreak;
  if (outcome === 'win') { s.wins++; s.winStreak++; s.lossStreak = 0; }
  else if (outcome === 'lose') { s.losses++; s.lossStreak++; s.winStreak = 0; }
  else { s.draws++; }
  s.blocks4 += gs.blocks4;
  if (outcome === 'win' && gs.winDir) { const [dx, dy] = gs.winDir; if (dx && dy) s.diagWins++; else if (dx) s.hWins++; else s.vWins++; }
  if (outcome === 'win' && gs.double > 0) s.doubleWins++;
  if (outcome === 'win' && gs.centerFirst) s.centerWins++;
  s.sizes[g.size] = 1;
  return { gs, prevLoss };
}
function xpFirstOfDay(p) { const d = today(); if (p.lastXpDay !== d) { p.lastXpDay = d; return 2; } return 1; }

const magicWins = new Map();
function processResult(g, ctx, outcome, r) {
  const p = P();
  const res = { outcome, xp: null, ach: [], stamps: [], rating: null, others: [] };
  if (ctx.mode === 'ai') {
    const info = ctx.info, n = info.n, hc = humanColor();
    const { gs, prevLoss } = updateCommonStats(p, g, hc, outcome, r, ctx);
    res.best = gs.best;
    p.stats.aiGames++;
    const prevStars = p.stages[n]?.stars || 0;
    const mission = info.mission.key === 'fast' ? MISSIONS.fast.ok(gs, info.mission.n) : MISSIONS[info.mission.key].ok(gs);
    const won = outcome === 'win';
    let stars = 0;
    if (won) { stars = 1 + (!g.assisted ? 1 : 0) + (mission ? 1 : 0); if (ctx.helper) stars = 1; }
    res.stars = stars; res.prevStars = prevStars; res.mission = won && mission;
    p.stageLoss = p.stageLoss || {};
    let xp = 10 + (won ? 10 : 0) + Math.min(10, gs.blocks4 * 2);
    if (won) {
      const first = !(p.stages[n]?.stars > 0);
      p.stages[n] = { ...(p.stages[n] || {}), stars: Math.max(prevStars, stars), wins: (p.stages[n]?.wins || 0) + 1 };
      p.stageLoss[n] = 0;
      if (first) xp += info.xpFirst;
      if (stars > prevStars) xp += 10 * (stars - Math.max(0, prevStars));
      if (info.type === 'white') p.stats.whiteWins++;
      if (!g.assisted) p.stats.noAssistClears += first ? 1 : 0;
      p.stats.aiWins++;
      if (info.boss) {
        const wn = info.world.n;
        if (!p.bosses.includes(wn)) { p.bosses.push(wn); res.others.push(`보스 ${info.foe.emoji} ${josa(info.foe.name, '이', '가')} 친구가 됐어요!`); }
        for (let k = 1; k < 10; k++) { const m = (wn - 1) * 10 + k; if (!stageCleared(p, m)) p.stages[m] = { stars: 0, ...p.stages[m], skipped: true }; }
        for (const nw of [WORLDS[wn - 1], WORLDS[wn]]) if (nw && unlock(p, 'scene', nw.scene)) res.others.push(`🏞️ 새 무대: ${sceneById(nw.scene).name}`);
      }
      if (prevStars >= 3) xp = Math.round(xp / 2);
      if (gs.oppFours >= 2) res.stamps.push('대역전!');
      if (gs.myStones <= 12 && n >= 10) res.stamps.push('번개 승리!');
      if (gs.blocks4 >= 3) res.stamps.push('철벽!');
    } else {
      p.stageLoss[n] = (p.stageLoss[n] || 0) + 1;
      res.cheer = cheerFor(gs, p.stages[n]?.bestLossMoves);
      p.stages[n] = { ...(p.stages[n] || { stars: 0 }), bestLossMoves: Math.max(p.stages[n]?.bestLossMoves || 0, gs.myStones) };
      if (p.stages[n].stars === 0 && !p.stages[n].skipped && !p.stages[n].wins) { /* 기록만 */ }
    }
    xp *= xpFirstOfDay(p);
    res.xp = addXP(p, xp);
    res.ach = checkAchievements(p, { game: gs, won, stage: n, boss: info.boss, assisted: g.assisted, prevLossStreak: prevLoss });
    res.helperSuggest = !won && p.stageLoss[n] >= 3;
  } else if (ctx.mode === 'local' && ctx.cfg.magic) {
    // 마법 오목은 놀이로만: 점수, 경험치, 기록 어디에도 남기지 않고 오늘 몇 번 이겼는지만 화면에 보여 준다
    const id = c => g.players[c].profile?.pid || '손님' + g.players[c].name;
    if (r.winner) magicWins.set(id(r.winner), (magicWins.get(id(r.winner)) || 0) + 1);
    res.others.push({ line: `오늘 마법 오목: ${[1, 2].map(c => `${esc(g.players[c].name)} ${magicWins.get(id(c)) || 0}승`).join(', ')}` });
    return res;
  } else if (ctx.mode === 'local') {
    const sides = [1, 2].map(c => ({ c, pl: g.players[c] }));
    for (const { c, pl } of sides) {
      const pp = pl.profile; if (!pp) continue;
      const oc = outcome === 'draw' ? 'draw' : (r.winner === c ? 'win' : 'lose');
      const { gs, prevLoss } = updateCommonStats(pp, g, c, oc, r, ctx);
      pp.stats.localGames++;
      const opp = g.players[3 - c];
      if (opp.profile) { const o = pp.stats.opponents; if (!o.includes(opp.profile.pid)) o.push(opp.profile.pid); }
      if (oc === 'win') pp.stats.pvpStreak++; else if (oc === 'lose') pp.stats.pvpStreak = 0;
      let rt = null, gap = 0;
      if (ctx.cfg.ranked && opp.profile) {
        gap = (ctx.cfg.startR[3 - c] || 1000) - (ctx.cfg.startR[c] || 1000);
        rt = applyRating(pp, ctx.cfg.startR[3 - c], oc === 'win' ? 1 : oc === 'lose' ? 0 : 0.5);
      } else pp.stats.friendlyGames++;
      const xp = addXP(pp, (10 + (oc === 'win' ? 10 : 0)) * xpFirstOfDay(pp));
      const ach = checkAchievements(pp, { game: gs, won: oc === 'win', ratingGap: gap, prevLossStreak: prevLoss });
      res.others.push({ pp, xp, ach, rt, oc });
      if (pp.pid === p.pid) { res.xp = xp; res.ach = ach; res.rating = rt; }
    }
  } else if (ctx.mode === 'online') {
    const og = ctx.og, hc = og.myColor, opp = og.players[og.oppPid];
    const { gs, prevLoss } = updateCommonStats(p, g, hc, outcome, r, ctx);
    p.stats.onlineGames++;
    if (outcome === 'win') { p.stats.onlineWins++; p.stats.pvpStreak++; } else if (outcome === 'lose') p.stats.pvpStreak = 0;
    const o = p.stats.opponents; if (!o.includes(og.oppPid)) o.push(og.oppPid);
    const gap = (opp.r || 1000) - (og.players[p.pid].r || 1000);
    if (og.mode === 'rank' && r.reason !== 'disconnect') res.rating = applyRating(p, opp.r || 1000, outcome === 'win' ? 1 : outcome === 'lose' ? 0 : 0.5);
    else p.stats.friendlyGames++;
    let xp = 10 + (outcome === 'win' ? 15 + Math.max(0, Math.min(30, Math.round(gap / 10))) : 0);
    res.xp = addXP(p, xp * xpFirstOfDay(p));
    res.ach = checkAchievements(p, { game: gs, won: outcome === 'win', ratingGap: gap, prevLossStreak: prevLoss });
    if (outcome === 'win' && gap >= 200) res.stamps.push('고수 격파!');
    if (outcome === 'win' && gs.oppFours >= 2) res.stamps.push('대역전!');
    if (outcome === 'lose') res.cheer = gap > 0 ? `고수에게 졌지만 점수는 조금만 줄었어. 다음엔 이겨서 크게 받자!` : cheerFor(gs);
    online.publishProfile(p);
  }
  try { recordGame(g, ctx, outcome, r, res); } catch (e) { console.error('기록 실패', e); }
  save();
  return res;
}

// ---------------- 한 판 기록(파이어베이스)
function syncLine() {
  const st = { on: '<span class="dot on"></span>기록 저장 중', connecting: '<span class="dot"></span>연결 중…', offline: '<span class="dot"></span>인터넷이 끊겨서 이 기기에 모아 두는 중', error: '<span class="dot"></span>연결 실패 (잠시 뒤 다시 시도)', off: '<span class="dot"></span>꺼짐' }[sync.state] || '';
  const last = sync.lastOk ? ` · 마지막 저장 ${new Date(sync.lastOk).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}` : '';
  const wait = (S.outbox || []).length ? ` · 올릴 기록 ${S.outbox.length}판` : '';
  return st + last + wait;
}
const b36 = n => n.toString(36);
const moveStr = g => g.b.moves.map(([x, y, c]) => b36(x) + b36(y) + c).join('');
const rockStr = rocks => (rocks || []).map(([x, y]) => b36(x) + b36(y)).join('');
const clean = o => JSON.parse(JSON.stringify(o));
function recordGame(g, ctx, outcome, r, res) {
  const base = { mode: ctx.mode, why: r.reason || '', size: g.size, mv: moveStr(g).slice(0, 1900), rk: rockStr(g.rocks), dur: Math.round((Date.now() - (g.t0 || Date.now())) / 1000) };
  if (ctx.mode === 'ai') {
    const info = ctx.info;
    logGame(P(), clean({ ...base, res: outcome, col: humanColor(), st: info.n, boss: !!info.boss, stars: res.stars || 0, opp: info.foe.name, oav: info.foe.emoji, xp: res.xp?.gained || 0, help: !!ctx.helper }));
  } else if (ctx.mode === 'local') {
    for (const o of res.others) {
      if (!o.pp) continue;
      const c = [1, 2].find(k => g.players[k].profile === o.pp), opp = g.players[3 - (c || 1)];
      logGame(o.pp, clean({ ...base, res: o.oc, col: c || 1, opp: opp.name, oav: opp.avatar, opid: opp.profile?.pid || '', rank: !!ctx.cfg.ranked, dr: o.rt?.delta ?? null, xp: o.xp?.gained || 0 }));
    }
  } else if (ctx.mode === 'online') {
    const og = ctx.og, opp = og.players[og.oppPid] || {};
    logGame(P(), clean({ ...base, res: outcome, col: og.myColor, opp: opp.name || '친구', oav: opp.avatar || '', opid: og.oppPid, rank: og.mode === 'rank', dr: res.rating?.delta ?? null, xp: res.xp?.gained || 0 }));
  }
}

function showResult(g, ctx, outcome, sm, winnerName) {
  const p = P(), box = $('#sfx'); if (!box) return;
  box.querySelectorAll('.pose').forEach(e => e.remove());
  view?.fx.clear();
  $('#game')?.classList.add('ended'); // 판을 위로 붙여 결과 창이 덜 가리게
  const live = () => G === g;
  const info = ctx.info;
  const title = ctx.mode === 'local' ? (outcome === 'draw' ? '🤝 비겼어요!' : `🎉 ${esc(winnerName)} 승리!`) : outcome === 'win' ? '🎉 승리!' : outcome === 'lose' ? '🌧️ 아쉬워요' : '🤝 비겼어요';
  let starsHtml = '';
  if (ctx.mode === 'ai') starsHtml = `<div class="res-stars">${[1, 2, 3].map(i => `<span class="rstar ${i <= sm.stars ? 'on' : ''}" style="--d:${i * 0.35}s">★</span>`).join('')}</div>
    <div class="res-mission ${sm.mission ? 'ok' : ''}">${sm.mission ? '🎯 미션 성공!' : outcome === 'win' && !(sm.stars >= 3) ? '⭐ 별 하나 남았어요: ' + esc(info.missionText) : '🎯 미션: ' + esc(info.missionText)}</div>`;
  const rt = sm.rating ? `<div class="res-rating">${tierBadge(sm.rating.stepAfter)} <b>${sm.rating.after}점</b> <span class="${sm.rating.delta >= 0 ? 'up' : 'down'}">(${sm.rating.delta >= 0 ? '+' : ''}${sm.rating.delta})</span>${sm.rating.shield ? ` <small>🛡️보호막 ${sm.rating.shield}</small>` : ''}</div>` : '';
  const local = ctx.mode === 'local' ? sm.others.map(o => o.line ? `<div class="res-line">${o.line}</div>` : `<div class="res-line">${avatarOf(o.pp)} ${esc(o.pp.name)}: +${o.xp.gained} 경험치${o.rt ? ` · ${tierOf(o.rt.stepAfter).label} ${o.rt.after}점 (${o.rt.delta >= 0 ? '+' : ''}${o.rt.delta})` : ''}${o.xp.levels.length ? ` · 🎉 Lv.${o.pp.level}!` : ''}</div>`).join('') : '';
  const others = ctx.mode !== 'local' ? sm.others.map(o => `<div class="res-line">${o}</div>`).join('') : '';
  // 져도 보여 주는 멋진 한 수, 이번에 딴 업적은 창 안의 줄로
  const nice = outcome === 'lose' && sm.best ? `<div class="res-nice">${cutBoard(g.size, g.rocks, g.b.moves.slice(0, sm.best.ply), sm.best.x, sm.best.y)}<p><b>멋진 한 수!</b>${NICE[sm.best.kind]}</p></div>` : '';
  const achs = ctx.mode !== 'local' ? (sm.ach || []).slice(0, 3).map(a => `<div class="res-line res-ach"><span>${a.i}</span> 업적 <b>${esc(a.n)}</b>${a.r ? ` 🎁 ${esc(rewardLabel(a.r[0], a.r[1]))}` : ''}</div>`).join('') + (sm.ach?.length > 3 ? `<div class="res-line res-ach">업적 ${sm.ach.length - 3}개를 더 땄어요</div>` : '') : '';
  let btns = '';
  if (ctx.mode === 'ai') {
    if (outcome === 'win') btns = `${info.n < 100 ? '<button class="btn primary big" id="r-next">다음 단계 ▶</button>' : ''}<button class="btn" id="r-again">다시 하기</button><button class="btn" id="r-map">🗺️ 지도</button>`;
    else btns = `<button class="btn primary" id="r-again">다시 하기</button><button class="btn" id="r-review">🔍 복기 보기</button>${info.n > 1 ? '<button class="btn" id="r-easy">쉬운 판 몸풀기</button>' : ''}${sm.helperSuggest ? '<button class="btn" id="r-helper">🐢 도우미 켜고 다시</button>' : ''}<button class="btn" id="r-map">🗺️ 지도</button>`;
  } else if (ctx.mode === 'local') btns = `<button class="btn primary big" id="r-swap">흑백 바꿔서 한 판 더</button>${ctx.cfg.magic ? '' : '<button class="btn" id="r-review2">🔍 수순 보기</button>'}<button class="btn" id="r-home">처음으로</button>`;
  else btns = `<div class="praise">칭찬 스티커 보내기: ${PRAISE.map((t, i) => `<button class="chip" data-pr="${i}">${t}</button>`).join('')}</div>
    <button class="btn primary big" id="r-re">🔁 한 판 더</button><button class="btn" id="r-review2">🔍 수순 보기</button><button class="btn" id="r-lobby">대전실로</button>`;
  const panel = document.createElement('div'); panel.className = 'result-panel ' + outcome;
  panel.innerHTML = `<h2>${title}</h2>${starsHtml}
    ${sm.xp ? `<div class="res-xp"><span id="r-lv">Lv.${sm.xp.from}</span><div class="xpbar big"><i id="r-xpbar" style="width:${Math.round(100 * sm.xp.fromXp / xpNeed(sm.xp.from))}%"></i></div><b>+${sm.xp.gained}</b></div>` : ''}
    ${rt}${local}${others}${outcome === 'lose' && sm.cheer && ctx.mode !== 'local' ? `<p class="cheer">🐢 ${esc(sm.cheer)}</p>` : ''}${nice}${achs}
    <div class="res-btns">${btns}</div>`;
  box.appendChild(panel);
  if (ctx.mode === 'ai' && sm.stars) setTimeout(() => { for (let i = 0; i < sm.stars; i++) setTimeout(() => live() && sound.play('star', { rate: 1 + i * 0.12 }), i * 350); }, 300);
  animateXP(sm.xp, p, live);
  if (sm.rating?.promoted) setTimeout(() => live() && promoFx(sm.rating, true), 1600);
  else if (sm.rating?.demoted) setTimeout(() => live() && promoFx(sm.rating, false), 1600);
  if (ctx.mode === 'local') setTimeout(() => showAchievements(sm.ach), 2000); else if (sm.ach?.length) setTimeout(() => live() && sound.play('achieve', { vol: 0.7 }), 1300);
  if (ctx.mode === 'local') setTimeout(() => sm.others.forEach(o => o.pp && o.pp.pid !== p.pid && showAchievements(o.ach, o.pp)), 3200);
  sound.bgm(outcome === 'win' ? 'clear_loop' : outcome === 'lose' ? 'fail_loop' : 'clear_loop');
  const on = (id, f) => { const b = $('#' + id); if (b) b.onclick = f; };
  // 보스 바로 도전은 다시 할 때도 이어지고, 새 월드·새 종류의 첫 단계는 교실과 설명을 거친다
  const again = { skip: ctx.skip };
  on('r-next', () => needsIntro(info.n + 1) ? stageModal(info.n + 1) : startAI(info.n + 1));
  on('r-again', () => startAI(info.n, again));
  on('r-helper', () => startAI(info.n, { ...again, helper: true }));
  on('r-easy', () => startAI(Math.max(1, info.n - 1)));
  on('r-map', () => leaveGameScreen());
  on('r-home', () => { G?.destroy(); G = null; setSad(false); go('home'); });
  on('r-lobby', () => leaveGameScreen());
  on('r-review', () => doReview(g, ctx));
  on('r-review2', () => replayView(g, null));
  on('r-swap', () => { const c = ctx.cfg; startLocal({ ...c, black: c.white, white: c.black, startR: c.startR ? { 1: c.startR[2], 2: c.startR[1] } : null }); });
  on('r-re', () => { online.requestRematch(); $('#r-re').disabled = true; $('#r-re').textContent = '친구를 기다리는 중…'; });
  panel.addEventListener('click', e => {
    const b = e.target.closest('[data-pr]'); if (!b) return;
    online.send({ t: 'praise', k: +b.dataset.pr }); p.stats.praiseSent++; save();
    const got = checkAchievements(p, null); save(); showAchievements(got);
    panel.querySelectorAll('[data-pr]').forEach(x => x.disabled = true); toast('💐 칭찬 스티커를 보냈어요!');
  });
}
const PRAISE = ['멋진 수비!', '끝까지 최고!', '그 공격 대단해!', '재밌었어!', '또 하자!'];

const NICE = { double: '한 번에 두 곳을 노렸어요', open4: '열린 4를 만들었어요', block4: '상대의 4를 막아 냈어요', open3: '열린 3을 만들었어요', block3: '상대의 열린 3을 막았어요' };
async function animateXP(x, p, live = () => true) {
  if (!x) return;
  const bar = $('#r-xpbar'), lv = $('#r-lv'); if (!bar) return;
  await wait(700);
  let level = x.from;
  for (const L of x.levels) {
    if (!live()) return;
    bar.style.transition = 'width .6s'; bar.style.width = '100%'; await wait(650);
    if (!live()) return;
    level = L; if (lv) lv.textContent = 'Lv.' + level;
    bar.style.transition = 'none'; bar.style.width = '0%'; void bar.offsetWidth;
    levelUpFx(L, x.rewards.filter(r => LEVEL_REWARDS[L] === r), p);
    await wait(400);
  }
  bar.style.transition = 'width .7s';
  bar.style.width = (level >= 100 ? 100 : Math.round(100 * p.xp / xpNeed(level))) + '%';
}
function levelUpFx(L, rewards, p) {
  sound.jingle('levelup', 1800);
  burst({ n: 80, chars: ['⭐', '✨', '🌟'], up: true, y: innerHeight * 0.8, spread: 1.2 });
  const t = levelTitle(L);
  const extra = rewards.map(([k, v]) => `🎁 ${esc(rewardLabel(k, v))}`).join('<br>') + (L % 5 === 0 ? '<br>🎁 선택 상자 1개! (처음 화면에서 열어요)' : '') + (L % 10 === 0 ? `<br>🏷️ 새 칭호 '${t.name}'` : '');
  if (stageOpen) { toast(`<b>Lv.${L}</b> 레벨 업!${extra ? '<br>' + extra : ''}`, 3200); return; }
  const d = document.createElement('div'); d.className = 'levelup';
  d.innerHTML = `<div class="lu-num">Lv.${L}</div><div class="lu-text">레벨 업!</div>${extra ? `<div class="lu-rew">${extra}</div>` : ''}`;
  document.body.appendChild(d); setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3100);
}
function promoFx(rt, up) {
  const d = document.createElement('div'); d.className = 'levelup ' + (up ? 'promo' : 'demo');
  if (up) { sound.jingle('promote'); burst({ n: rt.newAnimal ? 140 : 60, chars: [rt.tier.emoji, '✨', '⭐'] }); }
  else sound.play('demote');
  d.innerHTML = up ? `<div class="lu-num">${rt.tier.emoji}</div><div class="lu-text">${rt.newAnimal ? '새 등급으로 변신!' : '별 하나 더!'}</div><div class="lu-rew">${rt.tier.label}${rt.newAnimal ? '<br>🛡️ 보호막 3판 (등급이 안 내려가요)' : ''}</div>`
    : `<div class="lu-num">${rt.tier.emoji}</div><div class="lu-text small">다시 올라가 보자!</div><div class="lu-rew">${rt.tier.label}</div>`;
  document.body.appendChild(d); setTimeout(() => d.classList.add('out'), 2600); setTimeout(() => d.remove(), 3100);
}
let achQueue = Promise.resolve();
function showAchievements(list, who) {
  if (!list || !list.length) return;
  for (const a of list) achQueue = achQueue.then(async () => {
    sound.jingle('achieve', 1500);
    toast(`<span class="ach-i">${a.i}</span><b>업적 달성!</b> ${esc(a.n)}${who ? ` <small>(${esc(who.name)})</small>` : ''}${a.r ? `<br><small>🎁 ${esc(rewardLabel(a.r[0], a.r[1]))}</small>` : ''}`, 3000, 'ach');
    await wait(900);
  });
}

// ---------------- 복기
async function doReview(g, ctx) {
  const p = P();
  const m = modal(`<h2>🔍 복기 중…</h2><p>어디서 바뀌었는지 찾고 있어요 🐢</p>`, { dismiss: false });
  let r = null;
  try { r = await askAI({ type: 'review', state: { size: g.size, rocks: g.rocks, moves: g.b.moves.map(x => x.slice()) }, me: humanColor(), startPly: g.preCount, rule: g.rule }); } catch (e) {}
  m.close(); if (G !== g) return;
  p.stats.reviews++; const got = checkAchievements(p, null); save(); showAchievements(got);
  replayView(g, r);
}
function replayView(g, r) {
  const moves = g.b.moves.map(x => x.slice());
  let k = r ? r.ply : moves.length;
  const m = modal(`<h2>${r ? '🔍 여기서 막았으면!' : '📼 수순 보기'}</h2>
    ${r ? `<p class="rv-reason">🔵 파란 자리: <b>${esc(r.reason)}</b><br>🔴 빨간 동그라미: 그때 둔 자리</p>` : '<p>◀ ▶ 로 한 수씩 볼 수 있어요</p>'}
    <div class="rv-board" id="rvb"></div>
    <div class="row"><button class="btn" id="rv-prev">◀</button><span id="rv-k"></span><button class="btn" id="rv-next">▶</button></div>
    <div class="row">${r && gctx.mode === 'ai' ? '<button class="btn primary" id="rv-replay">이 장면부터 다시 두기</button>' : ''}<button class="btn" data-v="close">닫기</button></div>`, { cls: 'wide' });
  const rv = new BoardView($('#rvb', m.el), { onCell: () => {}, colorToMove: () => r ? humanColor() : 1 });
  const p = P(); rv.setSkins(p.equip.stone, p.equip.board); rv.setBoard(g.b); rv.locked = true; rv.showNumbers = !r;
  const show = () => {
    rv.viewMoves = moves.slice(0, k);
    rv.hl = (r && k === r.ply) ? { best: r.best, mistake: r.played, bestColor: humanColor() } : {};
    rv.showNumbers = !(r && k === r.ply);
    rv.kick(); rv.draw();
    $('#rv-k', m.el).textContent = `${k} / ${moves.length}`;
  };
  setTimeout(() => { rv.layout(); show(); }, 30);
  $('#rv-prev', m.el).onclick = () => { if (k > 0) { k--; show(); } };
  $('#rv-next', m.el).onclick = () => { if (k < moves.length) { k++; show(); } };
  const rp = $('#rv-replay', m.el);
  if (rp) rp.onclick = () => {
    if (G !== g) return;
    m.close(); rv.destroy();
    const pp = P(); pp.stats.replays++; const got = checkAchievements(pp, null); save(); showAchievements(got);
    const info = gctx.info, L = limitsFor(info.n), hc = humanColor();
    const players = { [hc]: { kind: 'human', name: pp.name, avatar: pp.avatar, photo: myPhoto(pp), profile: pp }, [3 - hc]: { kind: 'ai', name: info.foe.name, avatar: info.foe.emoji, img: info.foe.img } };
    const ng = new Game({ rule: g.rule, speed: info.speed,  mode: 'ai', size: g.size, rocks: g.rocks, pre: moves.slice(0, r.ply), players, stage: info.n, personality: info.foe.personality, undoMax: L.undo, hintMax: L.hint });
    ng.turn = hc; ng.assisted = true;
    startGame(ng, { ...gctx, helper: true });
    toast('🔁 그 장면부터 다시! 이번엔 파란 자리를 생각해 봐');
  };
  m.done.then(() => rv.destroy());
}

// ---------------- 쉬기 알림
async function maybeRest(g) {
  const min = S.settings.restMin; if (!min) return;
  const total = playMs + (Date.now() - playT0);
  if (total < Math.max(restNext, min * 60000)) return;
  await wait(3500);
  if (G !== g) return; // 벌써 새 판을 시작했으면 그 판이 끝난 뒤에
  const p = P();
  const m = modal(`<div class="rest"><div class="rest-av">${avatarOf(p)}<span class="rest-guide">${guideFace('clap')}</span></div><h2>${Math.round(total / 60000)}분 동안 열심히 했어요!</h2>
    <p>눈도 쉬고 몸도 쭉 펴 볼까요? 🙆</p><ol class="stretch"><li>👀 먼 곳 바라보기</li><li>🙆 팔 쭉 펴기</li><li>💧 물 한 모금</li></ol>
    <div class="row"><button class="btn" data-v="more">한 판만 더</button><button class="btn primary big" data-v="rest">🧸 쉬러 가기</button></div></div>`, { dismiss: false });
  const v = await m.done;
  if (v === 'rest') {
    p.stats.rests++; playMs = 0; restNext = 0; playT0 = Date.now();
    const got = checkAchievements(p, null); save(); showAchievements(got);
    if (G && G !== g && !G.over) return; // 창이 떠 있는 사이 온라인 새 판이 시작됐으면 그 판은 두게 한다
    G?.destroy(); G = null; setSad(false); go('home'); toast('잘 쉬고 와요! 진행은 다 저장됐어요 💾');
  } else { restNext = total + 5 * 60000; }
}

// ---------------- 둘이 하기
SCREENS.local = () => {
  const p = P(); sound.bgm('title'); homeScene();
  const list = profiles();
  let size = mySize(p), bp = p.pid, wp = list.find(x => x.pid !== p.pid)?.pid || 'guest', ranked = false, speed = 0, magic = false;
  const opt = (sel) => list.map(x => `<option value="${x.pid}" ${x.pid === sel ? 'selected' : ''}>${esc(x.avatar)} ${esc(x.name)}</option>`).join('') + `<option value="guest" ${sel === 'guest' ? 'selected' : ''}>🙂 손님</option>`;
  app.innerHTML = `<div class="panel">
    <div class="topbar"><button class="btn-icon" id="back">◀</button><h2>👫 둘이 하기</h2>${MusicBtn.html('mini nosnd')}</div>
    <label class="field">⚫ 흑 (먼저 둬요)<select id="bp">${opt(bp)}</select></label>
    <label class="field">⚪ 백<select id="wp">${opt(wp)}</select></label>
    <div class="field">놀이<div class="seg" id="gm"><button class="on" data-g="plain">오목</button><button data-g="magic">✨ 마법 오목</button></div></div>
    <div id="gmcard" hidden>${ruleCard('magic')}<p class="hint-text">내 차례에 마법 하나를 쓰고 돌도 하나 놓아요. 마법을 쓴 차례에는 다섯을 못 만들어요. 얼음은 상대가 두 번 두면 녹아요. 놀이로만 하는 판이라 점수와 기록에는 남지 않아요.</p></div>
    ${sizeSeg(size)}
    <div class="field">한 수 시간<div class="seg" id="sp">${[[0, '없음'], [60, '60초'], [30, '30초']].map(([s, t]) => `<button class="${s === speed ? 'on' : ''}" data-t="${s}">${t}</button>`).join('')}</div></div>
    <label class="check" id="rkl"><input type="checkbox" id="rk"> 🏅 랭크전 (두 사람 모두 프로필이면 대전 점수가 바뀌어요)</label>
    <button class="btn primary big" id="go">시작! ▶</button>
    <p class="hint-text">가족 한 명씩 프로필을 만들어 두면 둘이 하기에서도 점수와 경험치가 쌓여요.</p></div>`;
  $('#back').onclick = () => go('home');
  $('#gm').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; magic = b.dataset.g === 'magic'; $$('#gm button').forEach(x => x.classList.toggle('on', x === b)); $('#gmcard').hidden = !magic; $('#rkl').style.display = magic ? 'none' : ''; };
  onSize(app, s => { size = s; });
  $('#sp').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; speed = +b.dataset.t; $$('#sp button').forEach(x => x.classList.toggle('on', x === b)); };
  $('#go').onclick = () => {
    bp = $('#bp').value; wp = $('#wp').value; ranked = !magic && $('#rk').checked;
    if (bp === wp && bp !== 'guest') { toast('서로 다른 사람을 골라요'); return; }
    const mk = id => { if (id === 'guest') return { name: '손님', avatar: '🙂', profile: null }; const x = S.profiles[id]; return { name: x.name, avatar: x.avatar, photo: myPhoto(x), profile: x }; };
    const black = mk(bp), white = mk(wp);
    const rk = ranked && black.profile && white.profile;
    if (ranked && !rk) toast('손님이 있으면 친선전으로 해요');
    startLocal({ black, white, size, speed, magic, ranked: rk, startR: rk ? { 1: black.profile.rating.r, 2: white.profile.rating.r } : null });
  };
};

// ---------------- 온라인 대전실
let inviteModal = null;
SCREENS.lobby = () => {
  const p = P(); sound.bgm('title'); homeScene();
  if (online.state === 'off') connectOnline();
  const render = () => {
    if (cur !== 'lobby') return;
    const list = online.list();
    const st = { on: '<span class="dot on"></span>연결됨', connecting: '<span class="dot"></span>연결 중…', reconnecting: '<span class="dot"></span>다시 연결 중…', error: '⚠️ 연결 안 됨', off: '<span class="dot"></span>꺼짐' }[online.state] || '';
    const statusTxt = s => s === 'playing' ? '🔴 대국 중' : s === 'busy' ? '🟡 신청 안 받음' : s === 'adventure' ? '🟢 모험 중 (신청 가능)' : '🟢 지금 접속 중';
    const ago = ts => { const m = Math.max(0, Math.round((online.now() - (+ts || 0)) / 60000)); return !ts ? '' : m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`; };
    const onN = list.filter(m => m.online).length;
    const lobHtml = `
      <div class="me-card glass small"><span class="av-big">${avatarOf(p)}</span><div class="me-info"><b>${esc(p.name)}</b> ${titleBadge(p)}<div>${tierBadge(p.rating.step, p.rating.r)}</div></div>
        <label class="check"><input type="checkbox" id="noinv" ${S.settings.noInvites ? '' : 'checked'}> 신청 받기</label></div>
      <div class="conn">${st} · 지금 접속 <b>${onN}명</b></div>
      <p class="hint-text lobby-tip">이 링크로 들어온 사람이 모두 보여요. 이름을 눌러 도전해요! 접속하지 않은 사람에게는 📮 도전장을 남길 수 있어요.</p>
      <div class="members">${list.length ? list.map(m => `<button class="member ${m.online ? '' : 'off'}" data-ch="${esc(m.pid)}">
          <span class="av-mid">${faceOf(m)}</span>
          <div class="m-info"><b>${esc(m.name)}</b> <span class="lv-badge">Lv.${+m.level || 1}</span><div>${tierBadge(+m.step || 0, +m.r || 1000)}</div><small>${m.online ? statusTxt(m.s) : `⚪ 접속 안 함${m.ts ? ' · ' + ago(m.ts) + ' 다녀감' : ''}`}</small></div>
          <span class="btn ${canAsk(m) ? 'primary' : ''} ch-btn">${canAsk(m) ? '도전!' : '📮 도전장'}</span></button>`).join('')
      : `<p class="empty">아직 이 링크로 들어온 다른 사람이 없어요.<br><small>다른 휴대폰이나 태블릿에서 같은 링크를 열면 바로 여기에 나타나요.</small></p>`}</div>`;
    if (lobHtml === render.last) return;
    render.last = lobHtml; $('#lob').innerHTML = lobHtml;
    const ni = $('#noinv'); if (ni) ni.onchange = () => { S.settings.noInvites = !ni.checked; save(); online.setStatus(S.settings.noInvites ? 'busy' : 'idle'); };
  };
  app.innerHTML = `<div class="panel lobby"><div class="topbar"><button class="btn-icon" id="back">◀</button><h2>🌐 온라인 대전실</h2><button class="btn-icon" id="share" title="링크 공유">🔗</button>${MusicBtn.html('mini nosnd')}</div>
    <div id="lob"></div>
    <p class="hint-text">온라인 대전은 구글 파이어베이스로 연결돼요. 이 링크로 들어온 사람끼리 서로 보이고 대전할 수 있어요.</p></div>`;
  $('#back').onclick = () => go('home');
  $('#share').onclick = shareLink;
  app.onclick = e => { const b = e.target.closest('[data-ch]'); if (b) challenge(b.dataset.ch); };
  cleanups.push(online.on('members', render), online.on('state', render));
  render();
};
function familyLink() { return `${location.origin}${location.pathname}`; }
async function shareLink() {
  const url = familyLink();
  try { if (navigator.share) { await navigator.share({ title: '오목 별빛 대모험', text: '오목 별빛 대모험에서 같이 오목 둬요!', url }); return; } } catch (e) {}
  try { await navigator.clipboard.writeText(url); toast('🔗 링크를 복사했어요!'); } catch (e) { modal(`<p>이 링크를 보내 주세요:</p><input class="copy" value="${esc(url)}" readonly><div class="row"><button class="btn" data-v="ok">닫기</button></div>`); }
}
const canAsk = m => m && m.online && (m.s === 'idle' || m.s === 'adventure');
let asking = false;
async function challenge(pid) { if (asking) return; asking = true; try { await challengeIn(pid); } finally { asking = false; } }
async function challengeIn(pid) {
  const p = P(), m = online.list().find(x => x.pid === pid); if (!m) return;
  if (!(canAsk(m))) {
    const why = !m.online ? '지금 접속해 있지 않아요.' : m.s === 'playing' ? '지금 다른 대국 중이에요.' : '지금은 신청을 받지 않아요.';
    const v = await modal(`<div class="stage-head"><span class="foe-big">${faceOf(m)}</span><div><h2>${esc(m.name)}</h2><p>${why}</p></div></div>
      <p>📮 <b>도전장</b>을 남기면 ${esc(josa(m.name, '이', '가'))} 게임을 열 때 알려 줘요. (3일 동안)</p>
      <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" data-v="go">📮 도전장 남기기</button></div>`).done;
    if (v !== 'go') return;
    online.sendLetter(pid); p.stats.invitesSent++; save(); sound.play('open');
    toast(`📮 ${esc(m.name)}에게 도전장을 남겼어요!`);
    return;
  }
  const d = previewDelta(p.rating.r, +m.r || 1000, p.rating.games);
  let mode = 'rank', speed = 30, size = knowsSize(m) ? mySize(p) : SIZE0;
  const md = modal(`<div class="stage-head"><span class="foe-big">${faceOf(m)}</span><div><h2>${esc(m.name)}에게 도전!</h2><div>${tierBadge(+m.step || 0, +m.r || 1000)}</div></div></div>
    <div class="field">방식<div class="seg" id="cm"><button class="on" data-m="rank">🏅 랭크전</button><button data-m="friendly">🕊️ 친선전</button></div></div>
    <p class="stakes" id="stk">랭크전: 이기면 <b class="up">+${d.win}점</b> · 지면 <b class="down">${d.lose}점</b></p>
    <div class="field">한 수 시간<div class="seg" id="cs"><button data-s="60">느긋하게 60초</button><button class="on" data-s="30">보통 30초</button></div></div>
    ${knowsSize(m) ? sizeSeg(size) : `<p class="hint-text">${esc(josa(m.name, '이', '가'))} 게임을 새로 열기 전이라 이번에는 15×15로 둬요.</p>`}
    <div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary big" data-v="go">신청 보내기</button></div>`);
  $('#cm', md.el).onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; mode = b.dataset.m; $$('#cm button', md.el).forEach(x => x.classList.toggle('on', x === b)); $('#stk', md.el).style.visibility = mode === 'rank' ? 'visible' : 'hidden'; };
  $('#cs', md.el).onclick = e => { const b = e.target.closest('[data-s]'); if (!b) return; speed = +b.dataset.s; $$('#cs button', md.el).forEach(x => x.classList.toggle('on', x === b)); };
  onSize(md.el, s => { size = s; });
  if (await md.done !== 'go') return;
  online.invite(pid, mode, speed, size);
  p.stats.invitesSent++; const got = checkAchievements(p, null); save(); showAchievements(got);
  sound.play('open');
  let left = 30;
  const wm = modal(`<div class="waiting"><span class="foe-big pulse">${faceOf(m)}</span><h2>${esc(m.name)}에게 신청했어요!</h2><p>대답을 기다리는 중… <b id="wl">${left}</b>초</p>
    <div class="row"><button class="btn" data-v="cancel">신청 취소</button></div></div>`, { dismiss: false });
  const timer = setInterval(() => { left--; const el = $('#wl', wm.el); if (el) el.textContent = left; if (left <= 0) { wm.close('timeout'); } }, 1000);
  const offD = online.on('declined', (msg) => wm.close(msg.busy ? 'busy' : 'declined'));
  const offS = online.on('start', () => wm.close('started'));
  const v = await wm.done; clearInterval(timer); offD(); offS();
  if (v === 'cancel' || v === 'timeout') { online.cancelInvite(); if (v === 'timeout') toast('대답이 없어요. 나중에 다시 해 봐요 🙏'); }
  if (v === 'declined') toast('지금은 어렵대요 🙏');
  if (v === 'busy') toast('지금 바쁘대요 (모험 중이거나 대국 중) 🙏');
}
// 도전장 받기: 대국 중이면 끝난 뒤에 보여 준다
const letters = [];
function onLetter(m) { if (!letters.some(x => x.id === m.id)) letters.push(m); showLetters(); }
async function showLetters() {
  if (!letters.length || (G && !G.over) || inviteModal || cur === 'game' || showLetters.busy) return;
  showLetters.busy = true;
  const m = letters.shift();
  const mem = online.list().find(x => x.pid === m.from.pid);
  const live = mem && mem.online && mem.s === 'idle';
  const mins = Math.max(0, Math.round((online.now() - (+m.ts || 0)) / 60000));
  sound.play('invite');
  const v = await modal(`<div class="waiting"><span class="foe-big pulse">${faceOf(mem || m.from)}</span><h2>📮 ${esc(m.from.name)}의 도전장!</h2>
    <p>${mins < 1 ? '방금' : mins < 60 ? mins + '분 전' : Math.round(mins / 60) + '시간 전'}에 도전장을 남겼어요.${live ? '<br><b>지금 접속해 있어요!</b>' : ''}</p>
    <div class="row"><button class="btn" data-v="no">나중에</button>${live ? '<button class="btn primary big" data-v="go">지금 도전하기!</button>' : '<button class="btn primary" data-v="back">📮 나도 도전장 보내기</button>'}</div></div>`).done;
  showLetters.busy = false;
  if (v === 'go') { await challenge(m.from.pid); }
  else if (v === 'back') { online.sendLetter(m.from.pid); toast(`📮 ${esc(m.from.name)}에게 도전장을 보냈어요!`); }
  setTimeout(showLetters, 400);
}
async function onInvite(inv) {
  if ((G && !G.over && gctx?.mode === 'online') || inviteModal) { online.respond(inv, false); return; }
  const playing = G && !G.over;
  sound.jingle('invite', 1500); sound.play('invite');
  let left = 30;
  inviteModal = modal(`<div class="waiting"><span class="foe-big pulse">${faceOf(inv.from)}</span><h2>${esc(josa(inv.from.name, '이', '가'))} 대전을 신청했어요!</h2>
    <p>${inv.mode === 'rank' ? '🏅 랭크전' : '🕊️ 친선전'} · <b>${sizeOf(inv.size)}×${sizeOf(inv.size)}</b> · 한 수 ${+inv.speed}초 · ${tierOf(+inv.from.step || 0).label}</p><p><b id="il">${left}</b>초 안에 대답해요</p>${playing ? '<p class="hint-text">수락하면 지금 하던 판은 그만두고 바로 시작해요</p>' : ''}
    <div class="row"><button class="btn" data-v="no">다음에</button><button class="btn primary big" data-v="yes">좋아, 하자!</button></div></div>`, { dismiss: false });
  const timer = setInterval(() => { left--; const el = $('#il', inviteModal?.el); if (el) el.textContent = left; if (left <= 0) inviteModal?.close('no'); }, 1000);
  const v = await inviteModal.done; clearInterval(timer); inviteModal = null;
  if (v === 'gone') return;
  online.respond(inv, v === 'yes');
  if (v === 'yes') { if (G && !G.over && gctx?.mode !== 'online') { G.destroy(); G = null; setSad(false); } const p = P(); p.stats.invitesAccepted++; const got = checkAchievements(p, null); save(); showAchievements(got); toast('곧 시작해요!'); }
}
async function onOnlineStart(og) {
  const p = P();
  $$('#modals .modal-back').forEach(m => m.closeModal?.(null)); // 단계 창이 대국 위에 남지 않게
  if (G && G.mode === 'online' && G.over) { G.destroy(); G = null; setSad(false); }
  const me = og.players[p.pid], op = og.players[og.oppPid];
  const myColor = og.myColor;
  // VS 화면
  const d = previewDelta(me.r || 1000, op.r || 1000, p.rating.games);
  const vs = modal(`<div class="vs-screen"><div class="vs-side"><span class="av-big">${avatarOf(p)}</span><b>${esc(me.name)}</b>${tierBadge(+me.step || 0)}<small>${myColor === 1 ? '⚫ 흑' : '⚪ 백'}</small></div>
    <div class="vs-mid">VS</div><div class="vs-side"><span class="av-big">${faceOf(op)}</span><b>${esc(op.name)}</b>${tierBadge(+op.step || 0)}<small>${myColor === 1 ? '⚪ 백' : '⚫ 흑'}</small></div></div>
    ${og.mode === 'rank' ? `<p class="stakes">이기면 <b class="up">+${d.win}점</b> · 지면 <b class="down">${d.lose}점</b></p>` : '<p class="stakes">🕊️ 친선전</p>'}
    <p class="stakes">판 ${sizeOf(og.size)}×${sizeOf(og.size)}</p>
    <p class="roulette">🎡 오늘의 무대: <b>${esc(sceneById(og.scene).name)}</b></p>`, { dismiss: false, cls: 'vs' });
  sound.play('start');
  await wait(2600); vs.close();
  const players = { 1: null, 2: null };
  players[myColor] = { kind: 'human', name: p.name, avatar: p.avatar, photo: myPhoto(p), profile: p };
  players[3 - myColor] = { kind: 'remote', name: op.name, avatar: op.avatar, photo: isPhoto(op.photo) ? op.photo : null };
  const g = new Game({ mode: 'online', size: sizeOf(og.size), players, speed: +og.speed || 30 });
  startGame(g, { mode: 'online', og, sceneId: og.scene, warn: false });
}
function setupOnlineGame() {
  const g = G, og = gctx.og;
  const off = online.on('game', m => {
    if (G !== g) return;
    if (m.t === 'mv') {
      if (g.over) return;
      if (m.n !== g.b.moves.length + 1) { if (m.n <= g.b.moves.length) return; }
      g.place(m.x, m.y, 3 - og.myColor, { remote: true });
    } else if (m.t === 'rs' || m.t === 'to') { if (!g.over) g.finish({ winner: og.myColor, reason: 'resign', loser: 3 - og.myColor }); }
    else if (m.t === 'emo') emoteShow(3 - og.myColor, m.k);
    else if (m.t === 'praise') { sound.play('achieve'); toast(`💐 ${esc(og.players[og.oppPid].name)}: "${esc(PRAISE[m.k] || '')}"`, 3500); }
    else if (m.t === 're') { online.gotRematch(); toast('🔁 친구가 한 판 더 하재요!'); }
    else if (m.t === 'dc') { if (!g.over && !claiming) g.finish({ winner: 3 - og.myColor, reason: 'disconnect' }); } // 내가 1분 넘게 안 보여 상대가 먼저 이겼다
    else if (m.t === 'bye' && !g.over) {
      if (g.b.moves.length) g.finish({ winner: og.myColor, reason: 'resign', loser: 3 - og.myColor });
      else { toast('친구가 첫 수를 두기 전에 나갔어요. 이 판은 없던 걸로 할게요', 3600); leaveGameScreen(); }
    }
    else if (m.t === 'bye') { if (g.over) { toast('친구가 대전실로 나갔어요'); const b = $('#r-re'); if (b) { b.disabled = true; b.textContent = '친구가 나갔어요'; } } }
  });
  // 1분 동안 소식이 없을 때: 내 연결이 살아 있는 쪽만 이긴다. 서버에 먼저 적은 한쪽만 이기고, 내 인터넷이 끊겼으면 비긴 판으로 끝낸다
  let claiming = false, lastTick = Date.now();
  const GONE = 60000;
  const ping = setInterval(async () => {
    if (G !== g) return clearInterval(ping);
    const now = Date.now();
    // 화면이 꺼져 있다 돌아왔으면 그동안은 세지 않고 다시 기다린다
    if (now - lastTick > 20000) online.lastSeen[og.oppPid] = now;
    lastTick = now;
    if (g.over) { online.send({ t: 'ping' }); return; }
    const tm = $('#turnmsg');
    if (online.state !== 'on') {
      const down = now - (online.downAt || now);
      if (tm) tm.textContent = `내 인터넷이 끊겼어요. 다시 연결하는 중… (${Math.max(0, Math.round((GONE - down) / 1000))}초)`;
      online.lastSeen[og.oppPid] = now;
      if (down > GONE) g.finish({ winner: 0, reason: 'disconnect' });
      return;
    }
    online.send({ t: 'ping' });
    const since = now - (online.lastSeen[og.oppPid] || now);
    if (since > 20000 && tm) tm.textContent = `📶 친구 연결 확인 중… (${Math.max(0, Math.round((GONE - since) / 1000))}초)`;
    if (since > GONE && !claiming) {
      claiming = true;
      const who = await online.claimAbsent();
      claiming = false;
      if (G !== g || g.over || !who) return;
      g.finish({ winner: who === 'me' ? og.myColor : who === 'opp' ? 3 - og.myColor : 0, reason: 'disconnect' });
    }
  }, 5000);
  cleanups.push(off, () => clearInterval(ping));
}
const EMOTES = ['잘 부탁해!', '좋은 수야!', '잠깐 생각할게', '와, 대단해!', '한 판 더 할래?', '고마워, 재밌었어!', '다음에 또 하자', '미안, 실수했어', '👍', '😮', '🤔', '😄', '👏', '🙌'];
let lastEmo = 0;
async function emoteMenu() {
  const v = await modal(`<h2>😀 말하기</h2><div class="emotes">${EMOTES.map((t, i) => `<button class="chip" data-v="${i}">${t}</button>`).join('')}</div>`).done;
  if (v == null) return;
  if (Date.now() - lastEmo < 3000) { toast('조금 있다가 다시 말해요'); return; }
  lastEmo = Date.now();
  online.send({ t: 'emo', k: +v }); emoteShow(gctx.og.myColor, +v);
}
function emoteShow(c, k) {
  const el = $(`.pl[data-c="${c}"] .bubble`); if (!el) return;
  el.textContent = EMOTES[k] || ''; el.classList.add('show'); sound.play('pop', { vol: 0.6 });
  clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 2600);
}

// ---------------- 업적
SCREENS.achievements = () => {
  const p = P(); homeScene();
  const n = Object.keys(p.achievements).length;
  app.innerHTML = `<div class="panel"><div class="topbar"><button class="btn-icon" id="back">◀</button><h2>🏆 업적 ${n}/${ACHIEVEMENTS.length}</h2>${MusicBtn.html('mini nosnd')}</div>
    <div class="ach-grid">${ACHIEVEMENTS.map(a => { const got = p.achievements[a.id]; const hidden = a.h && !got;
      return `<div class="ach ${got ? 'got' : ''}"><span class="ach-i">${hidden ? '❓' : a.i}</span><b>${hidden ? '숨은 업적' : esc(a.n)}</b><small>${hidden ? '조건은 비밀!' : esc(a.d)}</small>${a.r && !hidden ? `<em>🎁 ${esc(rewardLabel(a.r[0], a.r[1]))}</em>` : ''}${got ? `<i>${new Date(got).toLocaleDateString('ko-KR')}</i>` : ''}</div>`; }).join('')}</div></div>`;
  $('#back').onclick = () => go('home');
};

// ---------------- 꾸미기
let cusTab = 'avatar';
SCREENS.custom = () => {
  const p = P(); homeScene();
  const lvOf = (k, v) => { for (const [L, r] of Object.entries(LEVEL_REWARDS)) if (r[0] === k && r[1] === v) return `Lv.${L}`; const a = ACHIEVEMENTS.find(a => a.r && a.r[0] === k && a.r[1] === v); return a ? `업적 '${a.n}'` : k === 'scene' ? '모험 보스' : '선택 상자'; };
  const tabs = [['avatar', '🐰 캐릭터'], ['stone', '⚫ 돌'], ['board', '🟫 바둑판'], ['effect', '🎆 승리 효과'], ['pose', '🕺 포즈'], ['title', '🏷️ 칭호'], ['scene', '🏞️ 무대']];
  let items = '';
  const card = (k, v, label, preview, on) => { const ok = has(p, k, v) || (k === 'title'); return `<button class="cus ${on ? 'on' : ''} ${ok ? '' : 'locked'}" data-k="${k}" data-v="${esc(v)}">${preview}<b>${esc(label)}</b>${ok ? '' : `<small>🔒 ${esc(lvOf(k, v))}</small>`}</button>`; };
  const usePh = !!myPhoto(p);
  if (cusTab === 'avatar') items = `<div class="photo-panel full"><span class="cus-av">${p.photo ? photoImg(p.photo, '내 사진') : '🙂'}</span>
      <div class="pp-text"><b>내 사진</b><small>사진함에서 고르거나 카메라로 바로 찍어요</small></div>
      <div class="pp-btns"><button class="btn small" id="ph-album">🖼️ 사진함</button><button class="btn small" id="ph-cam">📷 찍기</button>${p.photo ? '<button class="btn small" id="ph-del">🗑️ 지우기</button>' : ''}</div></div>`
    + (p.photo ? `<button class="cus ${usePh ? 'on' : ''}" data-k="photo" data-v="1"><span class="cus-av">${photoImg(p.photo, '내 사진')}</span><b>내 사진</b></button>` : '')
    + [...AVATARS_FREE, ...AVATARS_MORE, '🐻‍❄️'].map(a => card('avatar', a, '', `<span class="cus-av">${avFace(a)}</span>`, !usePh && p.avatar === a)).join('');
  if (cusTab === 'stone') items = STONES.map(s => card('stone', s.id, s.name, `<span class="cus-stones"><i style="background:radial-gradient(circle at 35% 30%,${s.b[0]},${s.b[1]})"></i><i style="background:${s.rainbow ? 'conic-gradient(#ff595e,#ffca3a,#8ac926,#1982c4,#6a4c93,#ff595e)' : `radial-gradient(circle at 35% 30%,${s.w[0]},${s.w[1]})`}"></i></span>`, p.equip.stone === s.id)).join('');
  if (cusTab === 'board') items = BOARDS.map(b => card('board', b.id, b.name, `<span class="cus-board" style="background:${b.bg};--l:${b.line}"></span>`, p.equip.board === b.id)).join('');
  if (cusTab === 'effect') items = EFFECTS.map(e => card('effect', e.id, e.name, `<span class="cus-av">${e.chars ? e.chars.join('') : '🎊'}</span>`, p.equip.effect === e.id)).join('');
  if (cusTab === 'pose') items = POSES.map(s => card('pose', s.id, s.name, `<span class="cus-av pose-prev ${s.id}">${avatarOf(p)}</span>`, p.equip.pose === s.id)).join('');
  if (cusTab === 'title') {
    const lt = []; for (const [L, name] of [[1, '새싹'], [10, '떡잎'], [20, '꽃봉오리'], [30, '꽃'], [40, '열매'], [50, '나무'], [60, '숲'], [70, '산'], [80, '구름'], [90, '별'], [100, '오목 전설']]) if (p.level >= L) lt.push(name);
    const all = [...new Set([...lt, ...p.unlocked.title])];
    items = `<button class="cus ${!p.equip.title ? 'on' : ''}" data-k="title" data-v="">🏷️<b>레벨 칭호 자동</b></button>` + all.map(t => `<button class="cus ${p.equip.title === t ? 'on' : ''}" data-k="title" data-v="${esc(t)}">🏷️<b>${esc(t)}</b></button>`).join('');
  }
  if (cusTab === 'scene') items = `<p class="hint-text full">좋아하는 무대를 3개까지 고르면 그 무대들만 나와요. 안 고르면 열린 무대 중에서 골고루 나와요.</p>` + SCENES.map(s => { const ok = has(p, 'scene', s.id); const fav = p.favScenes.includes(s.id);
    return `<button class="cus cus-stage ${fav ? 'on' : ''} ${ok ? '' : 'locked'}" data-k="scene" data-v="${s.id}"><span class="cus-scene" style="background:${s.sky}">${s.deco[0]?.[0] || ''}</span><b>${esc(s.name)}</b>${ok ? (fav ? '<small>❤️ 좋아요</small>' : '') : `<small>🔒 ${esc(lvOf('scene', s.id))}</small>`}</button>`; }).join('');
  app.innerHTML = `<div class="panel"><div class="topbar"><button class="btn-icon" id="back">◀</button><h2>🎨 꾸미기</h2>${MusicBtn.html('mini nosnd')}</div>
    <div class="tabs">${tabs.map(([k, t]) => `<button class="${k === cusTab ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
    <div class="cus-grid">${items}</div></div>`;
  $('#back').onclick = () => go('home');
  const getPhoto = async how => {
    const url = await pickPhoto(how, modal, toast);
    if (!url) return;
    p.photo = url; p.showPhoto = true; p.stats.customized++;
    const got = checkAchievements(p, null); save(); showAchievements(got); online.publishProfile(p);
    sound.play('pop'); toast('📸 내 사진으로 바꿨어요!'); go('custom');
  };
  if ($('#ph-album')) {
    $('#ph-album').onclick = () => getPhoto('album');
    $('#ph-cam').onclick = () => getPhoto('camera');
    if ($('#ph-del')) $('#ph-del').onclick = async () => { if (await confirmBox('내 사진을 지울까요?', '지우기', '그대로')) { delete p.photo; p.showPhoto = false; save(); online.publishProfile(p); go('custom'); } };
  }
  app.onclick = e => {
    const t = e.target.closest('[data-tab]'); if (t) { cusTab = t.dataset.tab; go('custom'); return; }
    const c = e.target.closest('[data-k]'); if (!c) return;
    const k = c.dataset.k, v = c.dataset.v;
    if (k === 'photo') { p.showPhoto = true; save(); online.publishProfile(p); sound.play('toggle'); go('custom'); return; }
    if (k !== 'title' && !has(p, k, v)) { toast('🔒 아직 잠겨 있어요'); return; }
    if (k === 'avatar') { p.avatar = v; p.showPhoto = false; } else if (k === 'scene') { const i = p.favScenes.indexOf(v); if (i >= 0) p.favScenes.splice(i, 1); else { if (p.favScenes.length >= 3) p.favScenes.shift(); p.favScenes.push(v); } }
    else p.equip[k] = v || null;
    p.stats.customized++; const got = checkAchievements(p, null); save(); showAchievements(got);
    online.publishProfile(p);
    sound.play('toggle'); go('custom');
  };
};

// ---------------- 기록 보기 (아이별 대국 기록·승률·날짜별 판 수)
SCREENS.records = async (pid) => {
  homeScene();
  // 이 기기에 있는 프로필
  const people = new Map();
  for (const p of profiles()) people.set(p.pid, { pid: p.pid, name: p.name, avatar: p.avatar, photo: myPhoto(p), p });
  for (const r of Object.values(sync.remote)) if (!people.has(r.pid)) { let p = null; try { p = JSON.parse(r.data); } catch (e) {} if (p) people.set(r.pid, { pid: r.pid, name: r.name, avatar: r.avatar, photo: r.photo, p, remote: true }); }
  if (!people.size) return go('home');
  if (!people.has(pid)) pid = people.keys().next().value;
  const who = people.get(pid), p = who.p, st = p.stats || {}, rt = p.rating || {};
  const games = st.games || 0, wins = st.wins || 0, losses = st.losses || 0, draws = st.draws || 0;
  const rate = games ? Math.round(wins / games * 100) : 0;
  let stars = 0, top = 0; for (const [n, v] of Object.entries(p.stages || {})) { stars += v.stars || 0; if (v.stars > 0 || v.wins) top = Math.max(top, +n); }
  const achN = Object.keys(p.achievements || {}).length;
  app.innerHTML = `<div class="panel records"><div class="topbar"><button class="btn-icon" id="back">◀</button><h2>📊 기록 보기</h2>${MusicBtn.html('mini nosnd')}</div>
    <div class="who-tabs">${[...people.values()].map(x => `<button class="${x.pid === pid ? 'on' : ''}" data-who="${esc(x.pid)}"><span class="wt-av">${faceOf(x)}</span>${esc(x.name)}${x.remote ? ' ☁️' : ''}</button>`).join('')}</div>
    <div class="rec-sum glass">
      <div class="rs-head"><span class="av-big">${faceOf(who)}</span><div><b>${esc(p.name)}</b> ${titleBadge(migrateView(p))}<div>${tierBadge(rt.step || 0, rt.r || 1000)}</div></div></div>
      <div class="rs-grid">
        <div><b>${games}</b><small>전체 판</small></div><div><b>${wins}</b><small>이김</small></div><div><b>${losses}</b><small>짐</small></div><div><b>${rate}%</b><small>승률</small></div>
        <div><b>${top}</b><small>모험 단계</small></div><div><b>⭐${stars}</b><small>모은 별</small></div><div><b>${achN}</b><small>업적</small></div><div><b>${(p.days || []).length}</b><small>출석 도장</small></div>
      </div>
      <div class="rs-split"><span>🗺️ 모험 ${st.aiGames || 0}판 (${st.aiWins || 0}승)</span><span>👫 둘이 ${st.localGames || 0}판</span><span>🌐 온라인 ${st.onlineGames || 0}판 (${st.onlineWins || 0}승)</span>${draws ? `<span>🤝 비김 ${draws}</span>` : ''}</div>
    </div>
    <h3>📅 최근 2주 동안 둔 판</h3><div class="rec-days" id="rdays"><p class="hint-text">불러오는 중…</p></div>
    <h3>📜 최근 대국 <small id="rcount"></small></h3><div class="rec-list" id="rlist"><p class="hint-text">☁️ 기록을 불러오는 중…</p></div>
  </div>`;
  $('#back').onclick = () => go('home');
  app.onclick = e => { const t = e.target.closest('[data-who]'); if (t) go('records', t.dataset.who); };
  let list = [];
  try { list = await Promise.race([loadGames(pid), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), 12000))]); }
  catch (e) { if (cur === 'records') $('#rlist').innerHTML = '<p class="hint-text">기록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.</p>'; return; }
  if (cur !== 'records' || !$('#rlist')) return;
  // 날짜별 판 수(14일)
  const day = t => { const d = new Date(t); return `${d.getMonth() + 1}/${d.getDate()}`; };
  const days = []; for (let k = 13; k >= 0; k--) { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - k); days.push({ t: +d, n: 0, w: 0 }); }
  for (const g of list) { const d = days.find((x, i) => g.t >= x.t && (i === 13 || g.t < days[i + 1].t)); if (d) { d.n++; if (g.res === 'win') d.w++; } }
  const mx = Math.max(1, ...days.map(d => d.n));
  $('#rdays').innerHTML = days.map(d => `<div class="rd"><i style="height:${Math.round(d.n / mx * 70)}px"><em style="height:${d.n ? Math.round(d.w / d.n * 100) : 0}%"></em></i><b>${d.n || ''}</b><small>${new Date(d.t).getDate() === 1 || d === days[0] ? day(d.t) : new Date(d.t).getDate()}</small></div>`).join('')
    + `<p class="rd-legend"><span class="lg-all"></span>둔 판 <span class="lg-win"></span>이긴 판</p>`;
  $('#rcount').textContent = list.length ? `(${list.length}판)` : '';
  const modeTxt = g => g.mode === 'ai' ? `🗺️ 모험 ${g.st}단계${g.boss ? ' 👑' : ''}` : g.mode === 'local' ? '👫 둘이 하기' : `🌐 온라인${g.rank ? ' 점수전' : ' 친선'}`;
  const resTxt = { win: '<span class="rr win">이김</span>', lose: '<span class="rr lose">짐</span>', draw: '<span class="rr draw">비김</span>' };
  const when = t => new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  $('#rlist').innerHTML = list.length ? list.slice(0, 100).map((g, i) => `<button class="rec-row" data-gi="${i}">
      <span class="rr-when">${when(g.t)}${g.pending ? ' ⏳' : ''}</span><span class="rr-mode">${modeTxt(g)}</span>
      <span class="rr-opp">vs ${esc(g.oav || '')} ${esc(g.opp || '')}</span>${resTxt[g.res] || ''}
      <span class="rr-more">${g.stars ? '⭐'.repeat(g.stars) + ' ' : ''}${g.mv ? Math.floor(g.mv.length / 3) + '수' : ''}${g.dr ? ` · 점수 ${g.dr > 0 ? '+' : ''}${g.dr}` : ''}${g.xp ? ` · +${g.xp}xp` : ''}${g.why === 'resign' ? ' · 기권' : g.why === 'timeout' ? ' · 시간' : g.why === 'disconnect' ? ' · 연결 끊김' : ''}</span></button>`).join('')
    : '<p class="hint-text">아직 저장된 대국이 없어요. 한 판 두면 여기에 쌓여요!</p>';
  $('#rlist').onclick = e => {
    const r = e.target.closest('[data-gi]'); if (!r) return;
    const g = list[+r.dataset.gi]; if (!g?.mv) { toast('이 판은 수순이 없어요'); return; }
    const rocks = []; for (let k = 0; k + 1 < (g.rk || '').length; k += 2) rocks.push([parseInt(g.rk[k], 36), parseInt(g.rk[k + 1], 36)]);
    const b = createBoard(g.size || 15, rocks);
    for (let k = 0; k + 2 < g.mv.length + 1; k += 3) { const x = parseInt(g.mv[k], 36), y = parseInt(g.mv[k + 1], 36), c = +g.mv[k + 2]; if (c === 1 || c === 2) play(b, x, y, c); }
    replayView({ b, size: g.size || 15, rocks }, null);
  };
};
const migrateView = p => ({ level: p.level || 1, equip: p.equip || {} });

// ---------------- 설정
SCREENS.settings = () => {
  const p = P(), st = S.settings; homeScene();
  app.innerHTML = `<div class="panel"><div class="topbar"><button class="btn-icon" id="back">◀</button><h2>⚙️ 설정</h2>${MusicBtn.html('mini nosnd')}</div>
    <label class="field">🎵 배경 음악 <input type="range" min="0" max="1" step="0.05" id="s-bgm" value="${st.bgm}"></label>
    <label class="field">🔔 효과음 <input type="range" min="0" max="1" step="0.05" id="s-sfx" value="${st.sfx}"></label>
    <div class="field">돌 놓기<div class="seg" id="s-tap">${[['auto', '자동'], ['single', '한 번 탭'], ['double', '두 번 탭(실수 방지)']].map(([v, t]) => `<button class="${st.tapMode === v ? 'on' : ''}" data-v2="${v}">${t}</button>`).join('')}</div></div>
    <div class="field">쉬기 알림<div class="seg" id="s-rest">${[[0, '끄기'], [20, '20분'], [30, '30분'], [40, '40분']].map(([v, t]) => `<button class="${st.restMin === v ? 'on' : ''}" data-v2="${v}">${t}</button>`).join('')}</div></div>
    <label class="check"><input type="checkbox" id="s-warn" ${st.warn ? 'checked' : ''}> ⚠️ 위험 알림 (모험 1~20단계는 자리 표시, 21~40단계는 느리가 말로 알려 줘요)</label>
    <label class="check"><input type="checkbox" id="s-sad" ${st.sadFx ? 'checked' : ''}> 🌧️ 졌을 때 슬픈 연출</label>
    <label class="check"><input type="checkbox" id="s-rm" ${st.reduceMotion ? 'checked' : ''}> 🐌 움직임 줄이기</label>
    <h3>🔑 아이디·비밀번호</h3>
    ${p.account ? `<p class="sync-line">아이디 <b>${esc(p.account.id)}</b> — 다른 기기에서 "🔑 아이디로 들어가기"로 들어오면 지금 상태 그대로 이어져요</p>
      <div class="row wrap"><button class="btn" id="s-pw">🔒 비밀번호 바꾸기</button><button class="btn" id="s-acc">아이디 새로 만들기</button><button class="btn" id="s-login">다른 아이디로 들어가기</button></div>`
    : `<p class="sync-line">아이디를 만들면 휴대폰·태블릿·컴퓨터 어디서든 같은 아이디로 들어와 그대로 이어 할 수 있어요</p>
      <div class="row wrap"><button class="btn primary" id="s-acc">🔑 아이디 만들기</button><button class="btn" id="s-login">아이디로 들어가기</button></div>`}
    <h3>🌐 온라인 대전 · ☁️ 기록 저장</h3>
    <p class="sync-line">${syncLine()}</p>
    <p class="hint-text">이 링크로 들어온 사람은 누구나 온라인 대전실에서 서로 보여요.</p>
    <button class="btn" id="s-share">🔗 친구에게 보낼 링크</button>
    <h3>👤 프로필 (${esc(p.name)})</h3>
    <label class="field">이름 바꾸기<div class="row"><input id="s-nm" maxlength="8" value="${esc(p.name)}"><button class="btn" id="s-nm-ok">저장</button></div></label>
    <div class="row wrap"><button class="btn" id="s-exp">📤 다른 기기로 옮기기</button><button class="btn" id="s-imp">📥 가져오기</button><button class="btn danger" id="s-del">🗑️ 이 프로필 지우기</button></div>
    <div class="row wrap"><button class="btn" id="s-reset">🗺️ 모험 처음부터 다시 하기</button></div>
    <h3>ℹ️ 정보</h3>
    <div class="row wrap"><button class="btn" id="s-log">📜 업데이트 내역</button><button class="btn" id="s-cred">🎼 만든 사람들</button></div>
    <p class="hint-text">버전 v${VERSION} (${BUILD_DATE}) · 이 기기와 파이어베이스에 저장 · 광고·결제 없음</p></div>`;
  $('#back').onclick = () => go('home');
  $('#s-bgm').oninput = e => { st.bgm = +e.target.value; sound.setVolumes(); save(); };
  $('#s-sfx').oninput = e => { st.sfx = +e.target.value; sound.setVolumes(); save(); };
  $('#s-sfx').onchange = () => sound.stone();
  const seg = (id, key, num) => $(id).onclick = e => { const b = e.target.closest('[data-v2]'); if (!b) return; st[key] = num ? +b.dataset.v2 : b.dataset.v2; save(); $$(id + ' button').forEach(x => x.classList.toggle('on', x === b)); };
  seg('#s-tap', 'tapMode'); seg('#s-rest', 'restMin', true);
  $('#s-warn').onchange = e => { st.warn = e.target.checked; save(); };
  $('#s-sad').onchange = e => { st.sadFx = e.target.checked; save(); };
  $('#s-rm').onchange = e => { st.reduceMotion = e.target.checked; save(); homeScene(); };
  const offSync = sync.on('state', () => { const el = $('.sync-line'); if (el) el.innerHTML = syncLine(); }); cleanups.push(offSync);
  if ($('#s-share')) $('#s-share').onclick = shareLink;
  $('#s-nm-ok').onclick = () => { const v = $('#s-nm').value.trim(); if (!v) return; p.name = v.slice(0, 8); save(); online.publishProfile(p); toast('이름을 바꿨어요'); };
  $('#s-exp').onclick = async () => {
    const code = exportProfile(p);
    const m = modal(`<h2>📤 다른 기기로 옮기기</h2><p>아래 글자를 통째로 복사해서 다른 기기의 <b>설정 → 가져오기</b>에 붙여 넣어요.</p><textarea class="copy" readonly>${esc(code)}</textarea><div class="row"><button class="btn primary" id="cp">복사하기</button><button class="btn" data-v="ok">닫기</button></div>`);
    $('#cp', m.el).onclick = async () => { try { await navigator.clipboard.writeText(code); toast('복사했어요!'); } catch (e) { $('textarea', m.el).select(); } };
  };
  $('#s-imp').onclick = async () => {
    const m = modal(`<h2>📥 가져오기</h2><textarea class="copy" id="ic" placeholder="OMOK1:로 시작하는 글자를 붙여 넣어요"></textarea><div class="row"><button class="btn" data-v="no">취소</button><button class="btn primary" id="iok">가져오기</button></div>`);
    $('#iok', m.el).onclick = () => { try { const np = importProfile($('#ic', m.el).value); m.close(); toast(`${esc(np.name)} 프로필을 가져왔어요!`); connectOnline(); go('home'); } catch (e) { toast('글자가 올바르지 않아요'); } };
  };
  $('#s-del').onclick = async () => {
    const v = await modal(`<p class="big-q">${esc(p.name)} 프로필을 지울까요?</p><p class="hint-text">레벨·별·업적이 사라지고 되돌릴 수 없어요.</p>
      <div class="col"><button class="btn" data-v="here">📱 이 기기에서만 지우기<br><small>온라인 기록(파이어베이스)에는 남아요</small></button><button class="btn danger" data-v="all">🗑️ 온라인 기록까지 모두 지우기</button><button class="btn" data-v="no">취소</button></div>`).done;
    if (v !== 'here' && v !== 'all') return;
    if (v === 'all' && !(await confirmBox('정말 모든 기기와 온라인 기록에서 지울까요?', '모두 지우기', '취소'))) return;
    online.disconnect();
    if (v === 'all') { try { await deleteRemote(p.pid); } catch (e) { toast('온라인 기록은 인터넷이 연결되면 다시 지워 주세요'); } }
    deleteProfile(p.pid); go(profiles().length ? 'profiles' : 'create');
  };
  $('#s-log').onclick = showChangelog;
  $('#s-acc').onclick = () => showCreateAccount();
  $('#s-login').onclick = () => showLogin();
  if ($('#s-pw')) $('#s-pw').onclick = () => showChangePw();
  $('#s-reset').onclick = async () => {
    if (!(await confirmBox(`${esc(p.name)}의 모험을 1단계부터 다시 할까요?<br><small>단계 별과 보스 기록만 지워져요. 레벨·업적·꾸미기·대전 점수는 그대로예요.</small>`, '처음부터', '취소'))) return;
    p.stages = {}; p.bosses = []; p.stageLoss = {}; p.lessons = []; save();
    toast('🗺️ 모험을 1단계부터 다시 시작해요!'); go('home');
  };
  $('#s-cred').onclick = () => modal(`<h2>🎼 만든 사람들</h2><div class="scroll credits">
    <p><b>음악</b> MintoDog — Cozy·Magic·Sci-fi Puzzle, Amusement park Stage (CC0, OpenGameArt)</p>
    <p><b>효과음</b> Kenney — Casino Audio, Interface Sounds, Music Jingles (CC0, kenney.nl)</p>
    <p><b>글꼴</b> 배달의민족 주아체 (SIL Open Font License)</p>
    <p><b>온라인 대전·기록 저장</b> 구글 파이어베이스 (실시간 데이터베이스·익명 로그인, Firebase JS SDK — Apache 2.0)</p>
    <p><b>캐릭터 그림</b> ChatGPT 이미지 생성으로 우리 가족이 직접 만들었어요 (프로필 캐릭터 21종, 모험 상대 30종, 보스 10종, 거북이 선생님 느리)</p>
    <p><b>그 밖의 그림</b> 시스템 이모지</p></div><div class="row"><button class="btn primary" data-v="ok">닫기</button></div>`);
};

// 테스트·문제 해결용
window.__omok = { get G() { return G; }, get ctx() { return gctx; }, go, P, S, save, online, sync, startAI };
boot();
