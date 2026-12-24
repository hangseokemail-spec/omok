// 보스 특수 규칙(10·20·30단계). 화면·AI·시험이 함께 쓰는 순수 함수만 둔다.
//   acorn(도토리)  여섯 수마다 도토리가 빈 칸 하나에 떨어져, 두 사람이 한 번씩 그 칸에 못 둔다
//   ink(먹물이)    여섯 수마다 먹물이 3×3을 덮는다. 덮인 동안 돌이 안 보이고 아무도 못 둔다. AI도 못 본다
//   jelly(말랑이)  젤리 칸에 둔 돌은 화살표 쪽 옆 칸으로 한 번 미끄러진다. 옆 칸이 차 있으면 그 자리에 선다
// 도토리와 먹물은 떨어지기 두 수 전부터 자리를 미리 보여 준다.
import { EMPTY, BLACK, WHITE, at, inside, candidates, shapesAt, scoreShapes, rng32 } from './core.js';

export const EVERY = 6, WARN = 2, HOLD = 2;
export const STAGE_RULE = { 10: 'acorn', 20: 'ink', 30: 'jelly' };

const key = (x, y) => x + ',' + y;

export function makeRule(kind, b, seed = 1) {
  const r = { kind, seed, warn: null, on: null, jelly: [] };
  if (kind === 'jelly') r.jelly = jellyCells(b, seed);
  return r;
}

// 젤리 칸: 가운데 둘레에 8개(작은 판 6개). 화살표가 다른 젤리나 바위를 가리키지 않게 고른다
function jellyCells(b, seed) {
  const rng = rng32(seed * 131 + 7), n = b.size, c = (n / 2) | 0, out = [], used = new Set([key(c, c)]);
  const want = n >= 13 ? 8 : 6, D = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let t = 0; t < 500 && out.length < want; t++) {
    const x = c + Math.round((rng() * 2 - 1) * 4), y = c + Math.round((rng() * 2 - 1) * 4);
    const [dx, dy] = D[(rng() * 4) | 0], q = key(x + dx, y + dy);
    if (!inside(b, x + dx, y + dy) || used.has(key(x, y)) || used.has(q)) continue;
    if (b.cells[y * n + x] !== EMPTY || b.cells[(y + dy) * n + x + dx] !== EMPTY) continue;
    used.add(key(x, y)); used.add(q);
    out.push({ x, y, dx, dy });
  }
  return out;
}

// 도토리가 떨어질 자리: 돌 가까이에서 쓸모 있는 칸. 바로 다섯이 되는 칸은 피한다
function acornSpot(b, seed) {
  const rng = rng32(seed * 977 + b.moves.length * 31 + 3), sh = [0, 0, 0, 0], list = [];
  for (const [x, y] of candidates(b, 2)) {
    const p = scoreShapes(shapesAt(b, x, y, BLACK, sh)), q = scoreShapes(shapesAt(b, x, y, WHITE, sh));
    if (!p.five && !q.five) list.push({ x, y, s: p.s + q.s });
  }
  if (!list.length) return null;
  list.sort((p, q) => q.s - p.s);
  const m = list[(rng() * Math.min(8, list.length)) | 0];
  return { x: m.x, y: m.y };
}
// 먹물 자리(3×3의 가운데): 돌이 둘 넘게 덮이는 곳
function inkSpot(b, seed) {
  const rng = rng32(seed * 613 + b.moves.length * 17 + 5), n = b.size, list = [];
  for (let y = 1; y < n - 1; y++) for (let x = 1; x < n - 1; x++) {
    let k = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const v = at(b, x + dx, y + dy); if (v === BLACK || v === WHITE) k++; }
    if (k >= 2) list.push({ x, y, k });
  }
  if (!list.length) return null;
  list.sort((p, q) => q.k - p.k);
  const m = list[(rng() * Math.min(6, list.length)) | 0];
  return { x: m.x, y: m.y };
}

// 돌이 n개 놓인 뒤의 규칙 상태. 앞 상태와 판만 보고 정해지므로 무르기와 다시 두기에서도 똑같이 나온다
export function advance(r, b, n = b.moves.length) {
  if (!r || r.kind === 'jelly') return r;
  const k = n % EVERY, out = { ...r, fell: false };
  if (k === EVERY - WARN) { out.warn = (r.kind === 'acorn' ? acornSpot : inkSpot)(b, r.seed); out.on = null; }
  else if (k === 0 && n > 0) {
    // 도토리 자리에 먼저 돌을 두었으면 도토리는 튕겨 나간다
    const w = r.warn;
    out.on = w && (r.kind === 'ink' || b.cells[w.y * b.size + w.x] === EMPTY) ? { ...w } : null;
    out.fell = !!out.on; out.warn = null;
  } else if (k >= HOLD && k < EVERY - WARN) { out.on = null; out.warn = null; }
  return out;
}
// 처음부터 다시 계산(그 장면부터 다시 두기)
export function replayRule(kind, seed, size, rocks, moves, createBoard, play) {
  const b = createBoard(size, rocks);
  let r = makeRule(kind, b, seed);
  for (const [x, y, c] of moves) { play(b, x, y, c); r = advance(r, b); }
  return r;
}

export const inInk = (r, x, y) => !!(r && r.kind === 'ink' && r.on && Math.abs(r.on.x - x) <= 1 && Math.abs(r.on.y - y) <= 1);

// (x,y)를 눌렀을 때 돌이 어디에 서는가
export function resolve(r, b, x, y) {
  if (!inside(b, x, y)) return { ok: false, why: 'out' };
  if (r && r.kind === 'acorn' && r.on && r.on.x === x && r.on.y === y) return { ok: false, why: 'acorn' };
  if (inInk(r, x, y)) return { ok: false, why: 'ink' };
  if (b.cells[y * b.size + x] !== EMPTY) return { ok: false, why: 'full' };
  if (r && r.kind === 'jelly') {
    const j = r.jelly.find(j => j.x === x && j.y === y);
    if (j && at(b, x + j.dx, y + j.dy) === EMPTY) return { ok: true, x: x + j.dx, y: y + j.dy, slid: true };
  }
  return { ok: true, x, y, slid: false };
}

// 지금 돌이 설 수 없는 칸(도토리, 먹물, 미끄러지는 젤리 칸)
export function bansOf(r, b) {
  if (!r) return [];
  const out = [];
  if (r.kind === 'acorn' && r.on) out.push([r.on.x, r.on.y]);
  if (r.kind === 'ink' && r.on) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (inside(b, r.on.x + dx, r.on.y + dy)) out.push([r.on.x + dx, r.on.y + dy]);
  if (r.kind === 'jelly') for (const j of r.jelly) if (at(b, j.x, j.y) === EMPTY && at(b, j.x + j.dx, j.y + j.dy) === EMPTY) out.push([j.x, j.y]);
  return out;
}

// AI와 힌트가 보는 판: 먹물에 덮인 돌은 빠진다
export function viewOf(r, state) {
  if (!(r && r.kind === 'ink' && r.on)) return state;
  return { ...state, moves: state.moves.filter(([x, y]) => !inInk(r, x, y)) };
}
// (x,y)에 서고 싶을 때 거쳐 갈 수 있는 젤리 칸(없으면 null)
export function slideInto(r, b, x, y) {
  if (!r || r.kind !== 'jelly') return null;
  const j = r.jelly.find(j => j.x + j.dx === x && j.y + j.dy === y && at(b, j.x, j.y) === EMPTY);
  return j ? [j.x, j.y] : null;
}
