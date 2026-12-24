// 마법 오목(한 기기에서 둘이). 화면과 시험이 함께 쓰는 순수 함수만 둔다.
// 저마다 한 판에 바람·방패·얼음을 한 번씩. 내 차례에 마법 하나를 쓰고 돌도 하나 놓는다.
//   바람  내 돌 하나를 옆 칸으로 옮긴다
//   방패  내 돌 하나에 두른다. 그 둘레 여덟 칸은 상대가 얼릴 수 없다(이미 언 칸은 녹는다)
//   얼음  빈 칸 하나를 얼린다. 상대가 두 번 두는 동안 아무도 못 둔다
// 상대 돌은 건드리지 못하고, 마법을 쓴 차례에는 다섯을 완성할 수 없다.
import { EMPTY, inside, at, play, undo, winLineAt, isForbidden } from './core.js';

export const SPELLS = ['wind', 'shield', 'ice'];
export const ICE_PLIES = 4; // 얼린 차례의 내 돌 + 상대 + 나 + 상대

export const newMagic = () => ({ used: { 1: {}, 2: {} }, ice: [], shields: [], cast: null });
const near = (a, x, y) => Math.abs(a.x - x) <= 1 && Math.abs(a.y - y) <= 1;
export const isIce = (m, x, y) => !!m && m.ice.some(i => i.x === x && i.y === y);
export const canCast = (m, c, kind) => !!m && !m.cast && !m.used[c][kind];
const spend = (m, c, kind) => ({ ...m, used: { ...m.used, [c]: { ...m.used[c], [kind]: true } }, cast: kind });

const hasFive = (b, c) => b.moves.some(([x, y, k]) => k === c && winLineAt(b, x, y));

// 돌 하나를 옮긴 판으로 바꾼다(둔 차례는 그대로)
export function moveStone(b, from, to) {
  const keep = b.moves.map(m => m.slice()), i = keep.findIndex(m => m[0] === from[0] && m[1] === from[1]);
  if (i < 0) return false;
  while (b.moves.length > i) undo(b);
  keep[i] = [to[0], to[1], keep[i][2]];
  for (let k = i; k < keep.length; k++) play(b, ...keep[k]);
  return true;
}
// 바람: 옮길 수 있으면 null, 아니면 까닭
export function windWhy(m, b, c, from, to) {
  if (at(b, ...from) !== c) return 'notmine';
  if (!inside(b, ...to) || at(b, ...to) !== EMPTY || (from[0] === to[0] && from[1] === to[1])) return 'full';
  if (Math.abs(from[0] - to[0]) > 1 || Math.abs(from[1] - to[1]) > 1) return 'far';
  if (isIce(m, ...to)) return 'ice';
  moveStone(b, from, to);
  const five = hasFive(b, c);
  moveStone(b, to, from);
  return five ? 'five' : null;
}
export function windTargets(m, b, c, from) {
  const out = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const to = [from[0] + dx, from[1] + dy]; if (!windWhy(m, b, c, from, to)) out.push(to); }
  return out;
}
export function castWind(m, b, c, from, to) {
  if (!canCast(m, c, 'wind')) return { ok: false, why: 'used' };
  const why = windWhy(m, b, c, from, to);
  if (why) return { ok: false, why };
  moveStone(b, from, to);
  const n = spend(m, c, 'wind');
  n.shields = m.shields.map(s => s.x === from[0] && s.y === from[1] ? { ...s, x: to[0], y: to[1] } : s);
  n.ice = melt(n);
  return { ok: true, m: n };
}
const melt = m => m.ice.filter(i => !m.shields.some(s => s.c !== i.c && near(s, i.x, i.y)));
export function castShield(m, b, c, [x, y]) {
  if (!canCast(m, c, 'shield')) return { ok: false, why: 'used' };
  if (at(b, x, y) !== c) return { ok: false, why: 'notmine' };
  const n = spend(m, c, 'shield');
  n.shields = [...m.shields, { x, y, c }]; n.ice = melt(n);
  return { ok: true, m: n };
}
export function castIce(m, b, c, [x, y]) {
  if (!canCast(m, c, 'ice')) return { ok: false, why: 'used' };
  if (!inside(b, x, y) || at(b, x, y) !== EMPTY || isIce(m, x, y)) return { ok: false, why: 'full' };
  if (m.shields.some(s => s.c !== c && near(s, x, y))) return { ok: false, why: 'shield' };
  const n = spend(m, c, 'ice');
  n.ice = [...m.ice, { x, y, left: ICE_PLIES, c }];
  return { ok: true, m: n };
}
// 돌을 둘 수 있으면 null, 아니면 까닭
export function stoneWhy(m, b, c, x, y) {
  if (at(b, x, y) !== EMPTY) return 'full';
  if (isIce(m, x, y)) return 'ice';
  if (isForbidden(b, x, y, c)) return 'ban';
  if (m.cast) {
    play(b, x, y, c); const w = winLineAt(b, x, y); undo(b);
    if (w) return 'five';
  }
  return null;
}
// 돌을 하나 놓은 뒤: 얼음이 한 겹씩 녹고 다음 사람은 다시 마법을 쓸 수 있다
export const afterStone = m => ({ ...m, cast: null, ice: m.ice.map(i => ({ ...i, left: i.left - 1 })).filter(i => i.left > 0) });
// 이 차례에 둘 곳이 하나라도 있는가
export function anyStone(m, b, c) { for (let y = 0; y < b.size; y++) for (let x = 0; x < b.size; x++) if (!stoneWhy(m, b, c, x, y)) return true; return false; }
