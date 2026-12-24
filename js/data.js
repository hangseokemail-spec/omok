// 게임 콘텐츠: 월드, 캐릭터, 무대, 꾸미기, 레벨 보상, 등급, 업적
import { ART } from './art.js';
import { STAGE_RULE } from './engine/rules.js';
export const WORLDS = [
  { n: 1, name: '새싹 숲', emoji: '🌱', scene: 'spring', size: 11, skill: '다섯 개 잇기 · 4 막기', mission: 'diag',
    foes: [['🐛', '꼬물이', 'calm'], ['🐞', '무당이', 'calm'], ['🐥', '삐약이', 'balanced']], boss: ['🐿️', '도토리', 'calm'] },
  { n: 2, name: '반짝 바다', emoji: '🌊', scene: 'beach', size: 15, skill: '열린 3 막기', mission: 'block4',
    foes: [['🦀', '집게', 'balanced'], ['🐠', '줄무늬', 'diag'], ['🐬', '돌돌이', 'attack']], boss: ['🐙', '먹물이', 'diag'] },
  { n: 3, name: '사탕 마을', emoji: '🍭', scene: 'candy', size: 15, skill: '열린 4 만들기', mission: 'open4',
    foes: [['🍬', '캔디', 'balanced'], ['🧁', '컵케', 'defense'], ['🍩', '도넛', 'attack']], boss: ['🧸', '말랑이', 'defense'] },
  { n: 4, name: '구름 하늘', emoji: '☁️', scene: 'skyisland', size: 15, skill: '열린 3으로 몰아붙이기', mission: 'three2',
    foes: [['🐦', '짹짹이', 'balanced'], ['🦋', '나풀이', 'diag'], ['🎈', '풍선이', 'tricky']], boss: ['🦅', '휘리', 'attack'] },
  { n: 5, name: '정글 신전', emoji: '🌴', scene: 'jungle', size: 15, skill: '4-3 양수겸장', mission: 'double',
    foes: [['🦜', '앵무', 'balanced'], ['🐸', '개굴이', 'tricky'], ['🐍', '스르르', 'attack']], boss: ['🐒', '끼끼', 'tricky'] },
  { n: 6, name: '화산 섬', emoji: '🌋', scene: 'dragoncave', size: 15, skill: '두 수 앞 계획', mission: 'double',
    foes: [['🦎', '도마뱀', 'attack'], ['🐗', '멧돼지', 'attack'], ['🐓', '꼬꼬', 'balanced']], boss: ['🐲', '불뚝이', 'attack'] },
  { n: 7, name: '바닷속 왕국', emoji: '🐚', scene: 'reef', size: 15, skill: '막으면서 반격하기', mission: 'block4x2',
    foes: [['🐡', '복어', 'defense'], ['🦑', '오징어', 'balanced'], ['🦭', '물범', 'tricky']], boss: ['🐋', '뿌우', 'balanced'] },
  { n: 8, name: '얼음 성', emoji: '❄️', scene: 'icecastle', size: 15, skill: '연속 4 공격 막기', mission: 'block4x2',
    foes: [['🐧', '펭이', 'defense'], ['🐻‍❄️', '북극곰', 'wall'], ['🦊', '눈여우', 'tricky']], boss: ['🦁', '서리', 'wall'] },
  { n: 9, name: '시간의 탑', emoji: '⏳', scene: 'library', size: 15, skill: '연속 4로 이기기', mission: 'double',
    foes: [['🐌', '달팽이', 'reader'], ['🤖', '로봇', 'balanced'], ['🐇', '시계토끼', 'tricky']], boss: ['🦉', '부엉', 'reader'] },
  { n: 10, name: '별빛 우주', emoji: '🌌', scene: 'galaxy', size: 15, skill: '종합 수읽기', mission: 'double',
    foes: [['🌟', '반짝이', 'balanced'], ['👽', '뿅뿅', 'tricky'], ['🌙', '달님', 'defense']], boss: ['🐱', '오대왕', 'perfect'] },
];

export const MISSIONS = {
  diag: { text: '대각선으로 이기기', ok: g => g.winDiag },
  block4: { text: '상대의 4를 막고 이기기', ok: g => g.blocks4 >= 1 },
  block4x2: { text: '상대의 4를 2번 막고 이기기', ok: g => g.blocks4 >= 2 },
  open4: { text: '열린 4를 만들고 이기기', ok: g => g.open4 >= 1 },
  three2: { text: '열린 3을 2번 만들고 이기기', ok: g => g.open3 >= 2 },
  double: { text: '한 수로 두 곳 공격(양수겸장)해서 이기기', ok: g => g.double >= 1 },
  fast: { text: n => `내 돌 ${n}개 안에 이기기`, ok: (g, n) => g.myStones <= n },
};

// 미션이 지금 어디까지 왔나. g는 Game.stats() 값. n/m을 셀 수 있는 것만 숫자로 보여 준다
export function missionNow(m, g) {
  const cnt = { block4: [g.blocks4, 1], block4x2: [g.blocks4, 2], open4: [g.open4, 1], three2: [g.open3, 2], double: [g.double, 1] }[m.key];
  if (cnt) return cnt[0] >= cnt[1] ? { done: true, text: '채웠어요' } : { done: false, text: `${cnt[0]}/${cnt[1]}` };
  if (m.key === 'fast') { const left = m.n - g.myStones; return left > 0 ? { done: false, text: `${left}개 남음` } : { done: false, over: true, text: '돌을 다 썼어요' }; }
  return { done: false, text: '' };
}

export const STAGE_TYPES = {
  normal: { name: '일반전', icon: '⚔️' },
  mission: { name: '미션전', icon: '🎯' },
  setup: { name: '배치전', icon: '🧩' },
  rocks: { name: '장애물전', icon: '🪨' },
  speed: { name: '스피드전', icon: '⏱️' },
  white: { name: '백 도전전', icon: '⚪' },
  boss: { name: '보스전', icon: '👑' },
};

// 단계 정보 만들기
export function stageInfo(n) {
  const w = WORLDS[Math.ceil(n / 10) - 1], k = n - (w.n - 1) * 10;
  const seq = ['normal', 'normal', 'mission', 'normal', 'setup', 'normal', 'rocks', 'normal', null, 'boss'];
  let type = seq[k - 1];
  if (!type) type = w.n <= 2 ? 'mission' : (w.n <= 6 ? 'speed' : 'white');
  if (k === 6) type = 'mission';
  const fi = (k + w.n) % 3;
  const foe = type === 'boss' ? w.boss : w.foes[fi];
  const foeImg = type === 'boss' ? ART.boss[w.n] : ART.foe[`${w.n}-${fi}`];
  let mission = { key: w.mission, n: 0 };
  if (type === 'mission' && k === 3) mission = { key: 'fast', n: 24 - w.n };
  const mtext = mission.key === 'fast' ? MISSIONS.fast.text(mission.n) : MISSIONS[mission.key].text;
  return {
    n, world: w, k, type, typeName: STAGE_TYPES[type].name, typeIcon: STAGE_TYPES[type].icon,
    foe: { emoji: foe[0], name: foe[1], personality: foe[2], img: foeImg || null },
    size: w.size, mission, missionText: mtext,
    playerColor: type === 'white' ? 2 : 1,
    speed: type === 'speed' ? 15 : 0,
    boss: type === 'boss',
    rule: STAGE_RULE[n] || null, // 보스 특수 규칙(10·20·30단계)
    scene: type === 'boss' ? w.scene : null,
    xpFirst: 20 + n + (type === 'mission' ? 15 : 0) + (type === 'boss' ? 30 : 0),
  };
}

// 배치전·장애물전 판 준비 (단계마다 항상 같게)
export function stageSetup(info, rng) {
  const N = info.size, c = (N / 2) | 0, rocks = [], pre = [];
  const used = new Set([c + ',' + c]);
  const pick = (r) => {
    for (let t = 0; t < 200; t++) {
      const x = c + Math.round((rng() * 2 - 1) * r), y = c + Math.round((rng() * 2 - 1) * r);
      const k = x + ',' + y;
      if (x < 0 || y < 0 || x >= N || y >= N || used.has(k)) continue;
      if (Math.abs(x - c) <= 1 && Math.abs(y - c) <= 1) continue;
      used.add(k); return [x, y];
    }
    return null;
  };
  if (info.type === 'rocks') for (let i = 0; i < 4 + Math.min(6, info.world.n); i++) { const p = pick(5); if (p) rocks.push(p); }
  if (info.type === 'setup') {
    for (let i = 0; i < 2 + (info.world.n > 4 ? 1 : 0); i++) {
      const a = pick(3), b = pick(3);
      if (a) pre.push([a[0], a[1], 1]); if (b) pre.push([b[0], b[1], 2]);
    }
  }
  return { rocks, pre };
}

// ---- 무대(배경)
// p: 파티클 [종류, 개수, 글자들], deco: [이모지, 왼쪽%, 아래%, 크기px, 움직임]
export const SCENES = [
  { id: 'spring', name: '봄 벚꽃 공원', sky: 'linear-gradient(#bfe6ff,#fde2ef 70%,#c9f0c0)', p: [['fall', 22, ['🌸', '🌸', '💮']]], deco: [['🌳', 3, 8, 90, 'sway'], ['🌸', 88, 10, 80, 'sway'], ['🐦', 75, 70, 32, 'bob']], bgm: 'flower', celebrate: ['🌸', '🌼', '✨'] },
  { id: 'beach', name: '여름 바닷가', sky: 'linear-gradient(#7fd3ff,#bdeeff 55%,#3fb2e8 56%,#ffe7a8 85%)', p: [['drift', 3, ['☁️']]], deco: [['☀️', 85, 78, 70, 'spin'], ['🌴', 2, 8, 96, 'sway'], ['🦀', 80, 3, 40, 'walk'], ['⛵', 60, 40, 44, 'bob']], bgm: 'beach', celebrate: ['🐬', '💦', '🌊', '✨'] },
  { id: 'autumn', name: '가을 단풍 숲', sky: 'linear-gradient(#ffd9a0,#ffb37a 60%,#d98b4c)', p: [['fall', 22, ['🍁', '🍂', '🍁']]], deco: [['🍁', 4, 10, 80, 'sway'], ['🌰', 86, 6, 40, 'bob'], ['🦔', 78, 4, 44, 'walk']], bgm: 'game2', celebrate: ['🍁', '🍂', '✨'], dark: false },
  { id: 'snow', name: '겨울 눈 마을', sky: 'linear-gradient(#20305a,#5a6fa8 60%,#e8f0ff 61%)', p: [['snow', 70]], deco: [['🏠', 4, 6, 80, 'none'], ['⛄', 84, 4, 70, 'bob'], ['🌲', 92, 10, 70, 'none'], ['🌲', 14, 12, 60, 'none']], bgm: 'snowland', celebrate: ['❄️', '⛄', '✨'], dark: true },
  { id: 'fireflies', name: '반딧불 밤 숲', sky: 'linear-gradient(#071a33,#11324a 60%,#123a2a)', p: [['firefly', 34]], deco: [['🌙', 82, 78, 60, 'pulse'], ['🌲', 2, 4, 110, 'none'], ['🌲', 88, 2, 100, 'none']], bgm: 'dream', celebrate: ['✨', '💛', '🌟'], dark: true },
  { id: 'rain', name: '비 오는 창가', sky: 'linear-gradient(#5d7189,#8ea2b8 70%,#6b5b4b 71%)', p: [['rain', 80]], deco: [['☔', 6, 6, 70, 'bob'], ['🪴', 88, 4, 60, 'none'], ['🐌', 72, 4, 36, 'walk']], bgm: 'game2', celebrate: ['🌈', '💧', '✨'], dark: true },
  { id: 'rainbow', name: '무지개 초원', sky: 'linear-gradient(#a8e1ff,#e5f7ff 60%,#9be38a 61%)', rainbow: true, p: [['drift', 4, ['☁️']], ['flutter', 5, ['🦋']]], deco: [['🌷', 6, 4, 48, 'sway'], ['🌼', 86, 4, 48, 'sway'], ['🐑', 75, 6, 52, 'walk']], bgm: 'flower', celebrate: ['🌈', '🦋', '🌼'] },
  { id: 'hanok', name: '한옥 마당', sky: 'linear-gradient(#ffcf8a,#ffe9c7 60%,#d8b48a 61%)', roof: true, p: [['fall', 8, ['🍂']]], deco: [['🏮', 10, 52, 44, 'swing'], ['🏮', 86, 52, 44, 'swing'], ['🌕', 80, 80, 56, 'pulse']], bgm: 'think', celebrate: ['🌸', '🎐', '✨'] },
  { id: 'desert', name: '사막 오아시스', sky: 'linear-gradient(#ffd27a,#ffe7b0 60%,#f2c06b 61%)', p: [['drift', 6, ['💨']]], deco: [['🌵', 6, 6, 80, 'none'], ['🐪', 70, 6, 70, 'walk'], ['🌴', 90, 8, 80, 'sway'], ['☀️', 12, 78, 64, 'spin']], bgm: 'game3', celebrate: ['🌵', '✨', '⭐'] },
  { id: 'pirate', name: '해적선 갑판', sky: 'linear-gradient(#5bc0ff,#a5e1ff 50%,#1e6fb0 51%)', p: [['drift', 3, ['☁️']]], deco: [['🏴‍☠️', 8, 60, 50, 'swing'], ['⚓', 88, 8, 56, 'bob'], ['🦜', 80, 58, 44, 'bob'], ['🗺️', 4, 6, 50, 'none']], bgm: 'park', celebrate: ['💰', '🪙', '✨'] },
  { id: 'jungle', name: '정글 신전', sky: 'linear-gradient(#5cb85c,#9be37a 50%,#3f8a3f)', p: [['fall', 10, ['🍃']], ['flutter', 3, ['🦋']]], deco: [['🌿', 2, 40, 80, 'sway'], ['🐒', 86, 50, 50, 'swing'], ['🦜', 10, 70, 44, 'bob'], ['🌴', 90, 4, 90, 'sway']], bgm: 'magic', celebrate: ['🍌', '🍃', '✨'] },
  { id: 'dragoncave', name: '용의 동굴', sky: 'linear-gradient(#2b0d0d,#6b1a10 55%,#ff7a2a)', p: [['ember', 40]], deco: [['🌋', 82, 6, 90, 'pulse'], ['🔥', 6, 4, 50, 'pulse'], ['💎', 14, 6, 34, 'pulse']], bgm: 'park', celebrate: ['🔥', '💎', '✨'], dark: true },
  { id: 'icecastle', name: '얼음 성', sky: 'linear-gradient(#bfe9ff,#e9f8ff 60%,#ffffff)', p: [['sparkle', 26], ['snow', 30]], deco: [['🏰', 82, 8, 96, 'none'], ['❄️', 8, 70, 46, 'spin'], ['🐧', 10, 4, 48, 'walk']], bgm: 'snowland', celebrate: ['❄️', '💎', '✨'] },
  { id: 'skyisland', name: '하늘섬', sky: 'linear-gradient(#64b8ff,#bfe4ff 70%,#ffffff)', p: [['drift', 6, ['☁️', '☁️', '🌥️']], ['rise', 4, ['🎈']]], deco: [['🏝️', 8, 50, 70, 'bob'], ['🪁', 82, 66, 48, 'swing'], ['🦅', 70, 80, 40, 'bob']], bgm: 'game1', celebrate: ['🎈', '☁️', '✨'] },
  { id: 'reef', name: '바닷속 산호초', sky: 'linear-gradient(#0a5d9a,#0b86c4 60%,#2bb5d8)', p: [['bubble', 34], ['swim', 5, ['🐠', '🐟', '🐡']]], deco: [['🪸', 4, 2, 70, 'sway'], ['🐚', 86, 2, 40, 'none'], ['🐙', 90, 10, 50, 'bob']], bgm: 'beach', celebrate: ['🐠', '🫧', '✨'], dark: true },
  { id: 'moon', name: '달 기지', sky: 'radial-gradient(circle at 80% 20%,#3a3f6b,#07081a 70%)', p: [['twinkle', 60], ['shoot', 1]], deco: [['🌍', 82, 70, 70, 'spin-slow'], ['🚀', 8, 30, 50, 'fly'], ['🛰️', 70, 40, 40, 'bob']], bgm: 'space', celebrate: ['🚀', '⭐', '✨'], dark: true },
  { id: 'galaxy', name: '은하수', sky: 'linear-gradient(135deg,#140a33,#3a1a6b 50%,#0a0a2a)', p: [['twinkle', 80], ['shoot', 2]], deco: [['🪐', 84, 74, 64, 'spin-slow'], ['🌠', 8, 80, 40, 'pulse']], bgm: 'dream', celebrate: ['🌠', '⭐', '💫'], dark: true },
  { id: 'candy', name: '사탕 나라', sky: 'linear-gradient(#ffd1ec,#ffe9f5 60%,#c8f2ff)', p: [['fall', 14, ['🍬', '🍭', '🍡']]], deco: [['🍭', 4, 6, 80, 'sway'], ['🧁', 86, 4, 60, 'bob'], ['🍩', 74, 4, 48, 'spin']], bgm: 'candy', celebrate: ['🍬', '🍭', '🧁'] },
  { id: 'park', name: '구름 위 놀이공원', sky: 'linear-gradient(#ff9ec7,#ffd6a5 60%,#b5e8ff)', p: [['rise', 8, ['🎈', '🎈', '🎈']]], deco: [['🎡', 84, 8, 96, 'spin-slow'], ['🎠', 6, 4, 70, 'bob'], ['🎪', 60, 4, 50, 'none']], bgm: 'park', celebrate: ['🎈', '🎉', '🎊'] },
  { id: 'toyroom', name: '장난감 방', sky: 'linear-gradient(#ffe7c2,#fff4e0 70%,#d9a46a 71%)', p: [['train', 1]], deco: [['🧸', 4, 6, 70, 'bob'], ['🪀', 86, 30, 40, 'bob'], ['🧩', 90, 4, 44, 'none'], ['🪁', 10, 70, 44, 'swing']], bgm: 'candy', celebrate: ['🧸', '🎁', '✨'] },
  { id: 'library', name: '마법 도서관', sky: 'linear-gradient(#3a2357,#6b3f8a 60%,#4a2a20 61%)', p: [['flutter', 6, ['📖', '📜', '📘']], ['sparkle', 18]], deco: [['📚', 4, 4, 70, 'none'], ['🕯️', 88, 6, 50, 'pulse'], ['⏳', 82, 60, 44, 'spin-slow']], bgm: 'think', celebrate: ['📖', '✨', '🔮'], dark: true },
  { id: 'palace', name: '궁궐의 밤', sky: 'linear-gradient(#0e1838,#2a3a72 60%,#3b2f2a 61%)', roof: true, p: [['twinkle', 30], ['firefly', 10]], deco: [['🏮', 10, 52, 48, 'swing'], ['🏮', 86, 52, 48, 'swing'], ['🌕', 80, 82, 56, 'pulse']], bgm: 'game3', celebrate: ['🏮', '🌕', '✨'], dark: true },
  { id: 'river', name: '강변 공원 야경', sky: 'linear-gradient(#0b1030,#27306a 55%,#1a2a50 56%,#0d1838)', city: true, p: [['twinkle', 20], ['drift', 1, ['🛥️']]], deco: [['🌉', 50, 34, 60, 'none'], ['🚲', 6, 4, 40, 'walk']], bgm: 'game3', celebrate: ['🎆', '🎇', '✨'], dark: true },
  { id: 'farm', name: '시골 논밭', sky: 'linear-gradient(#9fdcff,#e6f7ff 55%,#9ed26b 56%,#7bb84c)', p: [['flutter', 4, ['🦋']], ['drift', 2, ['☁️']]], deco: [['🌾', 4, 4, 60, 'sway'], ['🌾', 90, 4, 60, 'sway'], ['🐸', 76, 4, 40, 'bob'], ['🧑‍🌾', 14, 6, 50, 'none']], bgm: 'flower', celebrate: ['🌾', '🐸', '✨'] },
];
export const START_SCENES = ['spring', 'beach', 'autumn', 'snow', 'fireflies', 'rain', 'rainbow', 'hanok'];
export const sceneById = id => SCENES.find(s => s.id === id) || SCENES[0];

// ---- 꾸미기
export const STONES = [
  { id: 'classic', name: '기본 돌', b: ['#555', '#111'], w: ['#ffffff', '#cfcfcf'], snd: 'stone' },
  { id: 'candy', name: '별사탕 돌', b: ['#ff7eb6', '#c2185b'], w: ['#e0f7ff', '#7fd3ff'], snd: 'pop' },
  { id: 'shell', name: '조개 돌', b: ['#3a5f8a', '#13294b'], w: ['#fff6e6', '#f2d2b0'], snd: 'stone' },
  { id: 'shield', name: '방패 돌', b: ['#6b7b8c', '#28323d'], w: ['#ffffff', '#b9c6d2'], snd: 'block', mark: '🛡' },
  { id: 'jelly', name: '젤리 돌', b: ['#a66bff', '#5b21b6'], w: ['#fff8b0', '#ffd54a'], snd: 'drop' },
  { id: 'dragon', name: '용비늘 돌', b: ['#e53935', '#7f0000'], w: ['#fff3c4', '#ffb300'], snd: 'stone' },
  { id: 'pearl', name: '진주 돌', b: ['#4a4a6a', '#0d0d1a'], w: ['#ffffff', '#f3e6ff'], snd: 'block' },
  { id: 'silver', name: '은빛 돌', b: ['#2c3e70', '#0b1430'], w: ['#ffffff', '#aeb9c9'], snd: 'block' },
  { id: 'star', name: '별 돌', b: ['#3d2a7a', '#0b0630'], w: ['#fffbe0', '#ffe066'], snd: 'pop', mark: '★' },
  { id: 'forest', name: '숲 돌', b: ['#2e7d32', '#0b3d0e'], w: ['#f1fff0', '#b2f2bb'], snd: 'stone' },
  { id: 'rainbow', name: '무지개 돌', b: ['#333', '#000'], w: ['#fff', '#fff'], rainbow: true, snd: 'pop' },
];
export const BOARDS = [
  { id: 'wood', name: '나무 판', bg: 'linear-gradient(135deg,#f3c77b,#e0a85a)', line: '#6b4a1e' },
  { id: 'picnic', name: '소풍 돗자리', bg: 'repeating-conic-gradient(#ffd6d6 0 25%,#fff 0 50%) 0 0/48px 48px', line: '#b85c5c' },
  { id: 'notebook', name: '모눈 공책', bg: '#fdfdf8', line: '#7aa7d9' },
  { id: 'cloud', name: '구름 판', bg: 'linear-gradient(135deg,#e8f6ff,#cfe9ff)', line: '#6c9ac9' },
  { id: 'candy', name: '사탕 판', bg: 'linear-gradient(135deg,#ffe1f0,#ffd1e8)', line: '#c2569a' },
  { id: 'ice', name: '얼음 판', bg: 'linear-gradient(135deg,#e6fbff,#b8ecff)', line: '#4a9cc2' },
  { id: 'night', name: '밤하늘 판', bg: 'linear-gradient(135deg,#1c2350,#2e3a7a)', line: '#9fb0ff' },
  { id: 'sketch', name: '스케치북', bg: '#ffffff', line: '#444' },
  { id: 'oak', name: '고목 판', bg: 'linear-gradient(135deg,#a97142,#7a4a24)', line: '#2a1606' },
  { id: 'gold', name: '황금 판', bg: 'linear-gradient(135deg,#ffe58a,#f5b700)', line: '#7a5200' },
];
export const EFFECTS = [
  { id: 'confetti', name: '색종이', chars: null },
  { id: 'petals', name: '꽃가루', chars: ['🌸', '🌼', '🌷'] },
  { id: 'stars', name: '별비', chars: ['⭐', '🌟', '✨'] },
  { id: 'hearts', name: '하트', chars: ['💖', '💗', '💕'] },
  { id: 'rainbow', name: '무지개', chars: ['🌈', '☁️', '✨'] },
  { id: 'lightning', name: '번개', chars: ['⚡', '⚡', '✨'] },
  { id: 'snowflake', name: '눈꽃', chars: ['❄️', '❅', '✨'] },
  { id: 'galaxy', name: '은하수', chars: ['🌠', '💫', '🪐'] },
];
export const POSES = [
  { id: 'jump', name: '깡충 점프' }, { id: 'v', name: '브이' }, { id: 'banzai', name: '만세' }, { id: 'dance', name: '신나는 춤' }, { id: 'spin', name: '빙글빙글' },
];
export const AVATARS_FREE = ['🐰', '🐻', '🦊', '🐯', '🐼', '🐸', '🐱', '🐶'];
export const AVATARS_MORE = ['🐨', '🐹', '🐧', '🦁', '🐵', '🐷', '🦄', '🐲', '🦖', '🐳', '🦉', '🐙'];

// 레벨업 보상 (2레벨부터 차례로)
export const LEVEL_REWARDS = (() => {
  const seq = [
    ['avatar', '🐨'], ['stone', 'shell'], ['pose', 'v'], ['scene', 'desert'], ['board', 'cloud'], ['effect', 'stars'],
    ['avatar', '🐹'], ['scene', 'toyroom'], ['stone', 'jelly'], ['board', 'ice'], ['avatar', '🐧'], ['effect', 'hearts'],
    ['scene', 'park'], ['stone', 'forest'], ['pose', 'dance'], ['avatar', '🦁'], ['board', 'night'], ['scene', 'moon'],
    ['effect', 'rainbow'], ['avatar', '🐵'], ['stone', 'dragon'], ['scene', 'palace'], ['board', 'oak'], ['avatar', '🐷'],
    ['pose', 'spin'], ['scene', 'river'], ['effect', 'snowflake'], ['avatar', '🦄'], ['stone', 'star'], ['scene', 'farm'],
    ['avatar', '🐲'], ['effect', 'galaxy'], ['stone', 'rainbow'], ['avatar', '🦖'], ['avatar', '🐳'], ['avatar', '🦉'], ['avatar', '🐙'],
  ];
  const map = {};
  seq.forEach((r, i) => { map[i + 2] = r; });
  return map;
})();

export const LEVEL_TITLES = [
  [1, '새싹', '#6cc04a'], [10, '떡잎', '#9ad94a'], [20, '꽃봉오리', '#ff8fc7'], [30, '꽃', '#ff5a7a'], [40, '열매', '#ff9f43'],
  [50, '나무', '#a0703a'], [60, '숲', '#2f8f4e'], [70, '산', '#3a7bd5'], [80, '구름', '#56c3ff'], [90, '별', '#f5b700'], [100, '오목 전설', 'rainbow'],
];
export function levelTitle(lv) { let t = LEVEL_TITLES[0]; for (const r of LEVEL_TITLES) if (lv >= r[0]) t = r; return { name: t[1], color: t[2] }; }
export const xpNeed = lv => 50 + 10 * (lv - 1);

// ---- 대전 등급 (12종 동물 × 별 3개 + 오목왕 = 34칸)
export const TIER_ANIMALS = [
  ['🐣', '병아리'], ['🐰', '토끼'], ['🐿️', '다람쥐'], ['🦊', '여우'], ['🐼', '판다'], ['🐻', '곰'],
  ['🐯', '호랑이'], ['🦁', '사자'], ['🦅', '독수리'], ['🐉', '용'], ['🦄', '유니콘'],
];
export const STEP_POINTS = 30, BASE_RATING = 1000;
export const MAX_STEP = TIER_ANIMALS.length * 3; // 33 → 오목왕
export function stepFloor(step) { return BASE_RATING + STEP_POINTS * step; }
export function stepOfRating(r) { return Math.max(0, Math.min(MAX_STEP, Math.floor((r - BASE_RATING) / STEP_POINTS))); }
export function tierOf(step) {
  if (step >= MAX_STEP) return { emoji: '👑', name: '오목왕', stars: 0, label: '👑 오목왕', animal: TIER_ANIMALS.length };
  const a = Math.floor(step / 3), s = step % 3 + 1;
  return { emoji: TIER_ANIMALS[a][0], name: TIER_ANIMALS[a][1], stars: s, label: `${TIER_ANIMALS[a][0]} ${TIER_ANIMALS[a][1]} ${'★'.repeat(s)}`, animal: a };
}

// ---- 업적
// c: 조건(p=프로필, e=이번 사건), r: 보상 [종류, 값], h: 숨은 업적
const st = p => p.stats;
const stage = (p, n) => (p.stages[n]?.stars || 0) > 0;
const starsTotal = p => Object.values(p.stages).reduce((a, s) => a + (s.stars || 0), 0);
export const ACHIEVEMENTS = [
  // 첫날
  { id: 'start', i: '🌱', n: '첫 발자국', d: '프로필 만들기', c: () => true, r: ['title', '새내기'] },
  { id: 'firstGame', i: '🪨', n: '톡! 첫 돌', d: '한 판 끝까지 두기', c: p => st(p).games >= 1 },
  { id: 'firstWin', i: '🎉', n: '다섯 알 반짝', d: '처음으로 이기기', c: p => st(p).wins >= 1, r: ['effect', 'petals'] },
  { id: 'firstBlock', i: '🛡️', n: '철벽 방패', d: '상대의 4를 처음 막기', c: p => st(p).blocks4 >= 1, r: ['title', '꼬마 수비수'] },
  { id: 'star3', i: '⭐', n: '별 셋 반짝', d: '처음으로 별 3개 받기', c: p => Object.values(p.stages).some(s => s.stars >= 3), r: ['stone', 'candy'] },
  { id: 'custom', i: '🎨', n: '내 맘대로 꾸미기', d: '꾸미기에서 하나 바꾸기', c: p => st(p).customized >= 1, r: ['pose', 'banzai'] },
  { id: 'review', i: '🔍', n: '되돌아보는 눈', d: '진 판 복기를 처음 보기', c: p => st(p).reviews >= 1 },
  { id: 'local1', i: '👫', n: '같이 두자!', d: '둘이 하기 한 판 끝까지', c: p => st(p).localGames >= 1, r: ['board', 'picnic'] },
  // 첫 주
  { id: 'games10', i: '🔟', n: '열 판 친구', d: '누적 10판 두기', c: p => st(p).games >= 10 },
  { id: 'world1', i: '🌳', n: '숲을 지나서', d: '새싹 숲(10단계) 통과', c: p => stage(p, 10), r: ['title', '숲 탐험가'] },
  { id: 'stamps10', i: '📅', n: '도장 열 개', d: '서로 다른 10일 동안 플레이', c: p => (p.days || []).length >= 10 },
  { id: 'defender', i: '🧱', n: '수비 대장', d: '한 판에서 상대 3·4를 5번 막기', c: (p, e) => e && e.game && (e.game.blocks4 + e.game.blocks3) >= 5, r: ['stone', 'shield'] },
  { id: 'dirs', i: '🧭', n: '세 방향 척척', d: '가로·세로·대각선으로 각각 이기기', c: p => st(p).hWins && st(p).vWins && st(p).diagWins, r: ['title', '방향 박사'] },
  { id: 'sizes', i: '📏', n: '판 크기 구경꾼', d: '9·11·13·15줄 판에서 모두 두기', c: p => [9, 11, 13, 15].every(s => st(p).sizes && st(p).sizes[s]), r: ['board', 'notebook'] },
  { id: 'noResign10', i: '💪', n: '끝까지 씩씩', d: '기권 없이 10판 연속 끝까지', c: p => st(p).finishStreak >= 10, r: ['title', '끝까지 대장'] },
  { id: 'replay3', i: '🕵️', n: '복기 탐정', d: '"여기서 다시 두기" 3번', c: p => st(p).replays >= 3, r: ['title', '복기 탐정'] },
  // 레벨
  { id: 'lv5', i: '🌿', n: '쑥쑥 자라요', d: '레벨 5', c: p => p.level >= 5 },
  { id: 'lv10', i: '🌱', n: '떡잎이 났어요', d: '레벨 10', c: p => p.level >= 10 },
  { id: 'lv20', i: '🌷', n: '꽃봉오리', d: '레벨 20', c: p => p.level >= 20 },
  { id: 'lv30', i: '🌺', n: '활짝 피었어요', d: '레벨 30', c: p => p.level >= 30 },
  { id: 'lv50', i: '🌳', n: '반환점', d: '레벨 50', c: p => p.level >= 50, r: ['title', '반환점 통과'] },
  { id: 'lv70', i: '⛰️', n: '산처럼 우뚝', d: '레벨 70', c: p => p.level >= 70 },
  { id: 'lv90', i: '🌟', n: '별에 닿다', d: '레벨 90', c: p => p.level >= 90 },
  { id: 'lv100', i: '🏆', n: '오목 전설', d: '레벨 100', c: p => p.level >= 100, r: ['title', '살아있는 전설'] },
  // 모험
  { id: 'w2', i: '🌊', n: '파도를 넘어', d: '20단계 통과', c: p => stage(p, 20) },
  { id: 'w3', i: '🍭', n: '달콤한 승리', d: '30단계 통과', c: p => stage(p, 30), r: ['board', 'candy'] },
  { id: 'w4', i: '☁️', n: '구름 위로', d: '40단계 통과', c: p => stage(p, 40) },
  { id: 'w5', i: '🌴', n: '신전의 비밀', d: '50단계 통과', c: p => stage(p, 50), r: ['title', '탐험 대장'] },
  { id: 'w6', i: '🌋', n: '불꽃 용기', d: '60단계 통과', c: p => stage(p, 60) },
  { id: 'w7', i: '🐚', n: '깊은 바다', d: '70단계 통과', c: p => stage(p, 70) },
  { id: 'w8', i: '❄️', n: '얼음 왕국', d: '80단계 통과', c: p => stage(p, 80) },
  { id: 'w9', i: '⏳', n: '시간 여행자', d: '90단계 통과', c: p => stage(p, 90) },
  { id: 'w10', i: '🌌', n: '별빛 오목 명인', d: '100단계 통과', c: p => stage(p, 100), r: ['title', '별빛 명인'] },
  { id: 'worldStars', i: '🥇', n: '꽉 찬 별 숲', d: '한 월드의 모든 단계에서 별 3개', c: p => WORLDS.some(w => { for (let k = 1; k <= 10; k++) if ((p.stages[(w.n - 1) * 10 + k]?.stars || 0) < 3) return false; return true; }), r: ['board', 'gold'] },
  { id: 'stars30', i: '✨', n: '별 주머니 1', d: '별 30개', c: p => starsTotal(p) >= 30 },
  { id: 'stars100', i: '🌟', n: '별 주머니 2', d: '별 100개', c: p => starsTotal(p) >= 100 },
  { id: 'stars200', i: '💫', n: '별 주머니 3', d: '별 200개', c: p => starsTotal(p) >= 200 },
  { id: 'stars300', i: '🌠', n: '별 주머니 가득', d: '별 300개 모두', c: p => starsTotal(p) >= 300, r: ['title', '별 수집가'] },
  { id: 'bosses', i: '👑', n: '보스 친구 다 모여', d: '보스 10명 모두 이기기', c: p => (p.bosses || []).length >= 10, r: ['title', '보스들의 친구'] },
  // 기술
  { id: 'double', i: '🎯', n: '쌍둥이 공격', d: '한 수로 두 곳 공격해서 이기기', c: p => st(p).doubleWins >= 1, r: ['title', '작전가'] },
  { id: 'fast', i: '⚡', n: '번개 오목', d: '30단계 이상에서 내 돌 12개 안에 이기기', c: (p, e) => e && e.game && e.won && e.stage >= 30 && e.game.myStones <= 12, r: ['effect', 'lightning'] },
  { id: 'comeback', i: '🔄', n: '역전의 명수', d: '상대가 4를 2번 이상 만든 판에서 이기기', c: (p, e) => e && e.won && e.game && e.game.oppFours >= 2, r: ['title', '역전왕'] },
  { id: 'noAssist10', i: '🦸', n: '혼자 힘으로', d: '무르기·힌트 없이 단계 10개 통과', c: p => st(p).noAssistClears >= 10, r: ['stone', 'silver'] },
  { id: 'white5', i: '⚪', n: '백돌의 반격', d: '백 도전전에서 5번 이기기', c: p => st(p).whiteWins >= 5, r: ['stone', 'pearl'] },
  { id: 'wall', i: '🏰', n: '철벽 수비왕', d: '한 판에서 상대 4를 3번 막고 이기기', c: (p, e) => e && e.won && e.game && e.game.blocks4 >= 3, r: ['title', '철벽'] },
  { id: 'diag20', i: '↗️', n: '대각선 마스터', d: '대각선으로 20번 이기기', c: p => st(p).diagWins >= 20, r: ['board', 'sketch'] },
  { id: 'center10', i: '🎯', n: '한가운데 장군', d: '첫 수를 한가운데 두고 10번 이기기', c: p => st(p).centerWins >= 10, r: ['title', '한가운데 장군'], h: 1 },
  // 온라인
  { id: 'invite1', i: '👋', n: '안녕, 친구!', d: '온라인에서 처음 대전 신청 보내기', c: p => st(p).invitesSent >= 1 },
  { id: 'accept1', i: '🤝', n: '좋아, 하자!', d: '대전 신청 처음 받아 주기', c: p => st(p).invitesAccepted >= 1 },
  { id: 'onlineWin', i: '🌐', n: '첫 온라인 승리', d: '온라인 대전에서 처음 이기기', c: p => st(p).onlineWins >= 1, r: ['pose', 'banzai'] },
  { id: 'giant200', i: '🏹', n: '고수 격파', d: '나보다 200점 이상 높은 상대에게 이기기', c: (p, e) => e && e.won && e.ratingGap >= 200, r: ['title', '고수 사냥꾼'] },
  { id: 'giant400', i: '🗿', n: '거인 사냥꾼', d: '나보다 400점 이상 높은 상대에게 이기기', c: (p, e) => e && e.won && e.ratingGap >= 400, r: ['title', '거인 사냥꾼'] },
  { id: 'streak3', i: '🔥', n: '3연승 불꽃', d: '대전 3연승', c: p => st(p).pvpStreak >= 3 },
  { id: 'streak7', i: '⚡', n: '7연승 번개', d: '대전 7연승', c: p => st(p).pvpStreak >= 7, r: ['title', '번개'] },
  { id: 'family3', i: '👨‍👩‍👧', n: '다 함께', d: '서로 다른 3명과 대전하기', c: p => (st(p).opponents || []).length >= 3, r: ['title', '인기쟁이'] },
  { id: 'rank10', i: '🏅', n: '시즌 완주', d: '한 시즌에 랭크전 10판', c: p => (p.rating?.seasonGames || 0) >= 10 },
  { id: 'friendly30', i: '🕊️', n: '사이좋은 기사', d: '친선전 30판', c: p => st(p).friendlyGames >= 30, r: ['title', '사이좋은 기사'] },
  { id: 'praise10', i: '💐', n: '칭찬 부자', d: '칭찬 스티커 10장 보내기', c: p => st(p).praiseSent >= 10, r: ['title', '칭찬 천사'] },
  // 등급
  ...TIER_ANIMALS.slice(1).map((t, i) => ({ id: 'tier' + (i + 1), i: t[0], n: `${t[1]} 등급`, d: `대전 등급 ${t[1]} 달성`, c: p => (p.rating?.peak || 0) >= (i + 1) * 3 })),
  { id: 'tierKing', i: '👑', n: '오목왕', d: '대전 등급 오목왕 달성', c: p => (p.rating?.peak || 0) >= MAX_STEP, r: ['title', '오목왕'] },
  { id: 'phoenix', i: '🐦', n: '다시 일어서기', d: '등급이 내려간 뒤 다시 올라가기', c: p => st(p).bounceBack >= 1, r: ['title', '불사조'] },
  // 수집·꾸준함
  { id: 'scenes10', i: '🗺️', n: '무대 구경꾼', d: '무대 10곳 보기', c: p => (st(p).scenes || []).length >= 10 },
  { id: 'scenesAll', i: '🌍', n: '세계 여행가', d: '무대 24곳 모두 보기', c: p => (st(p).scenes || []).length >= SCENES.length, r: ['title', '세계 여행가'] },
  { id: 'stones8', i: '💎', n: '꾸미기 장인', d: '돌 스킨 8종 모으기', c: p => (p.unlocked.stone || []).length >= 8 },
  { id: 'games100', i: '💯', n: '백 판 장인', d: '누적 100판', c: p => st(p).games >= 100, r: ['title', '백 판 장인'] },
  { id: 'games1000', i: '🏛️', n: '천 판의 전설', d: '누적 1000판', c: p => st(p).games >= 1000, r: ['title', '천 판의 전설'] },
  // 숨은 업적
  { id: 'tumbler', i: '🪆', n: '오뚝이', d: '3연패 다음 판에서 이기기', c: (p, e) => e && e.won && e.prevLossStreak >= 3, r: ['title', '오뚝이'], h: 1 },
  { id: 'restBear', i: '🧸', n: '푹 쉰 곰돌이', d: '쉬기 알림에서 "쉬러 가기" 3번', c: p => st(p).rests >= 3, r: ['avatar', '🐻‍❄️'], h: 1 },
  { id: 'fullBoard', i: '🤝', n: '꽉 찬 바둑판', d: '판이 가득 차서 비기기', c: p => st(p).draws >= 1, h: 1 },
  { id: 'nailbiter', i: '😅', n: '아슬아슬', d: '100수가 넘은 긴 판에서 이기기', c: (p, e) => e && e.won && e.game && e.game.totalMoves > 100, h: 1 },
  { id: 'bossNoHint', i: '🦾', n: '맨손 보스 사냥', d: '힌트·무르기 없이 보스 이기기', c: (p, e) => e && e.won && e.boss && !e.assisted, h: 1 },
];
