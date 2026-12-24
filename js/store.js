// 저장(이 기기), 프로필, 경험치·레벨, 보상, 업적, 대전 점수
import { AVATARS_FREE, START_SCENES, LEVEL_REWARDS, xpNeed, ACHIEVEMENTS, STONES, BOARDS, EFFECTS, POSES, AVATARS_MORE, SCENES,
  BASE_RATING, stepOfRating, stepFloor, tierOf, MAX_STEP } from './data.js';

const KEY = 'omok-byeolbit-v1', TAB_KEY = 'omok-tab-active';
const rid = (n = 12) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const seasonNow = () => today().slice(0, 7);

const DEFAULT_SETTINGS = { bgm: 0.45, sfx: 0.8, tapMode: 'auto', reduceMotion: false, warn: true, restMin: 20, sadFx: true };

// 링크로 들어온 사람은 모두 한 방(ROOM)에 모인다 — 가족 코드 같은 구분 없음.
// (시험용: 주소에 ?room=zz… 를 붙이면 그 창에서만 따로 떨어진 방을 쓴다)
export const ROOM = (() => {
  try {
    const q = new URLSearchParams(location.search).get('room');
    if (q && /^zz[a-z0-9-]{4,22}$/.test(q)) sessionStorage.setItem('omok-room', q);
    return sessionStorage.getItem('omok-room') || 'omok-all';
  } catch (e) { return 'omok-all'; }
})();
export let S = load();
function load() {
  let s = null;
  try { s = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
  if (!s) s = { deviceId: rid(), profiles: {}, active: null, settings: { ...DEFAULT_SETTINGS }, familyCode: null, seenVersion: null };
  s.settings = { ...DEFAULT_SETTINGS, ...s.settings };
  // 예전 가족 코드에 있던 기록은 한 방으로 옮긴다(sync가 한 번 옮기고 oldFam을 지움)
  if (s.familyCode && s.familyCode !== ROOM && !/^zz/.test(s.familyCode) && !s.oldFam) s.oldFam = s.familyCode;
  s.familyCode = ROOM;
  for (const p of Object.values(s.profiles)) migrate(p);
  // 창(탭)마다 고른 프로필을 따로 기억 → 한 기기에서 창 두 개로 두 사람이 할 수 있게
  try { const ta = sessionStorage.getItem(TAB_KEY); if (ta && s.profiles[ta]) s.active = ta; } catch (e) {}
  return s;
}
const saveHooks = [];
export const onSave = fn => saveHooks.push(fn);
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { console.warn('save failed', e); }
  for (const f of saveHooks) try { f(); } catch (e) { console.error(e); }
}

function emptyStats() {
  return { games: 0, wins: 0, losses: 0, draws: 0, aiGames: 0, aiWins: 0, localGames: 0, onlineGames: 0, onlineWins: 0, friendlyGames: 0,
    blocks4: 0, hWins: 0, vWins: 0, diagWins: 0, doubleWins: 0, centerWins: 0, whiteWins: 0, noAssistClears: 0,
    finishStreak: 0, winStreak: 0, lossStreak: 0, pvpStreak: 0, reviews: 0, replays: 0, praiseSent: 0, rests: 0,
    invitesSent: 0, invitesAccepted: 0, customized: 0, bounceBack: 0, sizes: {}, scenes: [], opponents: [] };
}
export function migrate(p) {
  p.stats = { ...emptyStats(), ...p.stats };
  p.unlocked = p.unlocked || {};
  for (const k of ['avatar', 'stone', 'board', 'effect', 'pose', 'scene', 'title']) p.unlocked[k] = p.unlocked[k] || [];
  p.rating = { r: BASE_RATING, games: 0, step: 0, peak: 0, shield: 0, season: seasonNow(), seasonGames: 0, seasonPeak: 0, wins: 0, losses: 0, demotedFrom: -1, history: [], ...p.rating };
  p.stages = p.stages || {}; p.bosses = p.bosses || []; p.days = p.days || []; p.achievements = p.achievements || {};
  // 보스를 이겼는데 앞 단계가 잠긴 채 남은 옛 기록: 앞 단계를 '지나감'으로 열어 준다(별과 기록은 그대로)
  for (const wn of p.bosses) if (p.stages[wn * 10]?.stars > 0) for (let k = 1; k < 10; k++) { const n = (wn - 1) * 10 + k, s = p.stages[n]; if (!s || !(s.stars > 0 || s.skipped)) p.stages[n] = { stars: 0, ...s, skipped: true }; }
  p.boxes = p.boxes || 0; p.favScenes = p.favScenes || [];
  p.equip = { stone: 'classic', board: 'wood', effect: 'confetti', pose: 'jump', title: null, ...p.equip };
  return p;
}

export function newProfile(name, avatar) {
  const p = migrate({
    pid: rid(), name: name.trim().slice(0, 8), avatar, created: Date.now(), xp: 0, level: 1,
    unlocked: { avatar: [...AVATARS_FREE], stone: ['classic'], board: ['wood'], effect: ['confetti'], pose: ['jump'], scene: [...START_SCENES], title: [] },
  });
  S.profiles[p.pid] = p; S.active = p.pid; try { sessionStorage.setItem(TAB_KEY, p.pid); } catch (e) {} save();
  return p;
}
export const P = () => S.profiles[S.active] || null;
export const profiles = () => Object.values(S.profiles).sort((a, b) => a.created - b.created);
export function setActive(pid) { S.active = pid; try { sessionStorage.setItem(TAB_KEY, pid); } catch (e) {} save(); }
export function deleteProfile(pid) { delete S.profiles[pid]; if (S.active === pid) S.active = profiles()[0]?.pid || null; save(); }

export function touchDay(p) { const d = today(); if (!p.days.includes(d)) { p.days.push(d); if (p.days.length > 400) p.days.shift(); } }

// ---- 잠금 해제
export function has(p, kind, val) { return (p.unlocked[kind] || []).includes(val); }
export function unlock(p, kind, val) {
  if (!p.unlocked[kind]) p.unlocked[kind] = [];
  if (p.unlocked[kind].includes(val)) return false;
  p.unlocked[kind].push(val); return true;
}
export function rewardLabel(kind, val) {
  const f = (arr) => arr.find(x => x.id === val)?.name || val;
  switch (kind) {
    case 'avatar': return `캐릭터 ${val}`;
    case 'stone': return `돌 스킨 '${f(STONES)}'`;
    case 'board': return `바둑판 '${f(BOARDS)}'`;
    case 'effect': return `승리 효과 '${f(EFFECTS)}'`;
    case 'pose': return `승리 포즈 '${f(POSES)}'`;
    case 'scene': return `무대 '${f(SCENES)}'`;
    case 'title': return `칭호 '${val}'`;
    default: return val;
  }
}

// ---- 경험치·레벨
export function addXP(p, amount) {
  const out = { gained: amount, levels: [], rewards: [], boxes: 0, from: p.level, fromXp: p.xp };
  p.xp += amount;
  while (p.level < 100 && p.xp >= xpNeed(p.level)) {
    p.xp -= xpNeed(p.level); p.level++;
    out.levels.push(p.level);
    const r = LEVEL_REWARDS[p.level];
    if (r && unlock(p, r[0], r[1])) out.rewards.push(r);
    if (p.level % 5 === 0) { p.boxes++; out.boxes++; }
  }
  if (p.level >= 100) p.xp = Math.min(p.xp, xpNeed(100));
  return out;
}

// 선택 상자: 아직 없는 꾸미기 3개 중 하나 고르기
export function boxChoices(p) {
  const pool = [];
  for (const a of AVATARS_MORE) if (!has(p, 'avatar', a)) pool.push(['avatar', a]);
  for (const s of STONES) if (!has(p, 'stone', s.id) && !['shield', 'silver', 'pearl', 'candy'].includes(s.id)) pool.push(['stone', s.id]);
  for (const b of BOARDS) if (!has(p, 'board', b.id) && !['gold', 'notebook', 'sketch', 'picnic', 'candy'].includes(b.id)) pool.push(['board', b.id]);
  for (const e of EFFECTS) if (!has(p, 'effect', e.id) && !['lightning', 'petals'].includes(e.id)) pool.push(['effect', e.id]);
  for (const s of POSES) if (!has(p, 'pose', s.id) && s.id !== 'banzai') pool.push(['pose', s.id]);
  for (const s of SCENES) if (!has(p, 'scene', s.id)) pool.push(['scene', s.id]);
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, 3);
}

// ---- 업적
export function checkAchievements(p, ev) {
  const got = [];
  for (const a of ACHIEVEMENTS) {
    if (p.achievements[a.id]) continue;
    let ok = false;
    try { ok = !!a.c(p, ev); } catch (e) { ok = false; }
    if (ok) {
      p.achievements[a.id] = Date.now();
      if (a.r) unlock(p, a.r[0], a.r[1]);
      got.push(a);
    }
  }
  return got;
}

// ---- 대전 점수 (Elo, 지면 0.75배, 1000점 아래로 안 내려감)
export function expected(me, opp) { return 1 / (1 + Math.pow(10, (opp - me) / 400)); }
export function previewDelta(me, opp, games = 10) {
  const K = games < 5 ? 60 : 40, E = expected(me, opp);
  return { win: Math.round(K * (1 - E)), lose: -Math.round(K * E * 0.75), draw: Math.round(K * (0.5 - E) * ((0.5 - E) < 0 ? 0.75 : 1)) };
}
export function rollSeason(p) {
  const R = p.rating;
  if (R.season !== seasonNow()) {
    R.history.push({ season: R.season, peak: R.seasonPeak, games: R.seasonGames });
    if (R.history.length > 24) R.history.shift();
    R.r = Math.round(BASE_RATING + (R.r - BASE_RATING) * 0.5);
    R.step = stepOfRating(R.r); R.season = seasonNow(); R.seasonGames = 0; R.seasonPeak = R.step; R.shield = 0;
  }
}
export function applyRating(p, oppRating, result) {
  rollSeason(p);
  const R = p.rating, before = R.r, stepBefore = R.step;
  const d = previewDelta(R.r, oppRating, R.games);
  const delta = result === 1 ? d.win : result === 0 ? d.lose : d.draw;
  R.r = Math.max(BASE_RATING, R.r + delta);
  const shown = R.r - before;
  R.games++; R.seasonGames++;
  if (result === 1) R.wins++; else if (result === 0) R.losses++;
  const raw = stepOfRating(R.r);
  let promoted = false, demoted = false, newAnimal = false;
  if (raw > R.step) {
    newAnimal = Math.floor(raw / 3) > Math.floor(R.step / 3) || raw >= MAX_STEP;
    R.step = raw; promoted = true;
    if (newAnimal) R.shield = 3;
    if (R.demotedFrom >= 0 && R.step >= R.demotedFrom) { p.stats.bounceBack++; R.demotedFrom = -1; }
  } else if (raw < R.step) {
    if (R.shield > 0) { /* 보호막 */ }
    else if (R.r < stepFloor(R.step) - 15) { if (R.demotedFrom < 0) R.demotedFrom = R.step; R.step = raw; demoted = true; }
  }
  if (!promoted && R.shield > 0) R.shield--;
  R.peak = Math.max(R.peak, R.step); R.seasonPeak = Math.max(R.seasonPeak, R.step);
  return { delta: shown, before, after: R.r, stepBefore, stepAfter: R.step, promoted, demoted, newAnimal, tier: tierOf(R.step), shield: R.shield };
}

// ---- 프로필 옮기기 (다른 기기로)
export function exportProfile(p) {
  const json = JSON.stringify(p);
  return 'OMOK1:' + btoa(unescape(encodeURIComponent(json)));
}
export function importProfile(code) {
  const raw = code.trim().replace(/^OMOK1:/, '');
  const p = migrate(JSON.parse(decodeURIComponent(escape(atob(raw)))));
  if (!p.pid || !p.name) throw new Error('bad');
  S.profiles[p.pid] = p; S.active = p.pid; save();
  return p;
}
export function setFamilyCode(code) { S.familyCode = code ? code.trim().toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) : null; save(); }
