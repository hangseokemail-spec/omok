// 오목 규칙과 모양(패턴) 판정 — 화면, AI 워커, 테스트가 함께 쓴다.
export const EMPTY = 0, BLACK = 1, WHITE = 2, ROCK = 3;
export const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

// 모양 코드 (한 방향 기준)
export const S = { NONE: 0, ONE: 1, TWO_C: 2, TWO_O: 3, THREE_C: 4, THREE_O: 5, FOUR: 6, OPEN4: 7, FIVE: 8 };

export function createBoard(size, rocks = []) {
  const b = { size, cells: new Int8Array(size * size), near: new Int16Array(size * size), moves: [], hash1: 0, hash2: 0 };
  for (const [x, y] of rocks) b.cells[y * size + x] = ROCK;
  return b;
}

export function cloneBoard(b) {
  const n = createBoard(b.size);
  n.cells.set(b.cells); n.near.set(b.near); n.moves = b.moves.map(m => m.slice()); n.hash1 = b.hash1; n.hash2 = b.hash2;
  return n;
}

// 같은 판을 다시 만든다 (워커로 보낼 때 사용)
export function boardFromState(st) {
  const b = createBoard(st.size, st.rocks || []);
  for (const [x, y, c] of st.moves) play(b, x, y, c);
  return b;
}
export function boardState(b, rocks) {
  return { size: b.size, rocks: rocks || rocksOf(b), moves: b.moves.map(m => m.slice()) };
}
export function rocksOf(b) {
  const r = [];
  for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === ROCK) r.push([i % b.size, (i / b.size) | 0]);
  return r;
}

export const inside = (b, x, y) => x >= 0 && y >= 0 && x < b.size && y < b.size;
export const at = (b, x, y) => (x >= 0 && y >= 0 && x < b.size && y < b.size) ? b.cells[y * b.size + x] : ROCK;

// Zobrist 해시 (32비트 두 개)
const Z = (() => {
  let s = 0x9e3779b9;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s >>> 0; };
  const t = [];
  for (let i = 0; i < 19 * 19 * 3; i++) t.push([rnd(), rnd()]);
  return t;
})();

export function play(b, x, y, c) {
  const i = y * b.size + x;
  b.cells[i] = c;
  b.moves.push([x, y, c]);
  const z = Z[i * 3 + c]; b.hash1 ^= z[0]; b.hash2 ^= z[1];
  nearAdd(b, x, y, 1);
}
export function undo(b) {
  const m = b.moves.pop();
  if (!m) return null;
  const [x, y, c] = m, i = y * b.size + x;
  b.cells[i] = EMPTY;
  const z = Z[i * 3 + c]; b.hash1 ^= z[0]; b.hash2 ^= z[1];
  nearAdd(b, x, y, -1);
  return m;
}
function nearAdd(b, x, y, d) {
  const n = b.size;
  for (let dy = -2; dy <= 2; dy++) {
    const yy = y + dy; if (yy < 0 || yy >= n) continue;
    for (let dx = -2; dx <= 2; dx++) {
      const xx = x + dx; if (xx < 0 || xx >= n) continue;
      b.near[yy * n + xx] += d;
    }
  }
}
export const isEmpty = (b, x, y) => inside(b, x, y) && b.cells[y * b.size + x] === EMPTY;
export function emptyCount(b) { let k = 0; for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === EMPTY) k++; return k; }

// (x,y)에 놓인 돌로 5개 이상(자유룰)이 되었는지
export function winLineAt(b, x, y) {
  const c = at(b, x, y);
  if (c !== BLACK && c !== WHITE) return null;
  for (const [dx, dy] of DIRS) {
    const line = [[x, y]];
    for (let k = 1; at(b, x + dx * k, y + dy * k) === c; k++) line.push([x + dx * k, y + dy * k]);
    for (let k = 1; at(b, x - dx * k, y - dy * k) === c; k++) line.unshift([x - dx * k, y - dy * k]);
    if (line.length >= 5) return { color: c, line, dir: [dx, dy] };
  }
  return null;
}

// ---- 모양 판정 표: 9칸(가운데가 내 돌), 바깥 8칸 상태(0 빈칸, 1 내 돌, 2 막힘) → 모양 코드
const POW3 = [1, 3, 9, 27, 81, 243, 729, 2187];
const TABLE = new Int8Array(6561);
(function buildTable() {
  const memo = new Map();
  const runLen = (L, i) => { let a = i, z = i; while (a > 0 && L[a - 1] === 1) a--; while (z < 8 && L[z + 1] === 1) z++; return [a, z]; };
  const fiveAt = L => { const [a, z] = runLen(L, 4); return z - a + 1 >= 5; };
  const fiveCells = L => {
    let k = 0;
    for (let e = 0; e < 9; e++) if (L[e] === 0) { L[e] = 1; if (fiveAt(L)) k++; L[e] = 0; }
    return k;
  };
  const key = L => L.join('');
  function classify(L) {
    const kk = key(L);
    if (memo.has(kk)) return memo.get(kk);
    let r;
    if (fiveAt(L)) r = S.FIVE;
    else {
      const f = fiveCells(L);
      if (f >= 2) r = S.OPEN4;
      else if (f === 1) r = S.FOUR;
      else {
        let best = S.NONE;
        let stones = 0; for (let i = 0; i < 9; i++) if (L[i] === 1) stones++;
        for (let e = 0; e < 9 && best < S.THREE_O; e++) if (L[e] === 0) {
          L[e] = 1;
          const f2 = fiveCells(L) ;
          if (!fiveAt(L)) {
            if (f2 >= 2) best = Math.max(best, S.THREE_O);
            else if (f2 === 1) best = Math.max(best, S.THREE_C);
          }
          L[e] = 0;
        }
        if (best === S.NONE) {
          for (let e = 0; e < 9 && best < S.TWO_O; e++) if (L[e] === 0) {
            L[e] = 1;
            const c2 = classify(L);
            if (c2 === S.THREE_O) best = Math.max(best, S.TWO_O);
            else if (c2 === S.THREE_C) best = Math.max(best, S.TWO_C);
            L[e] = 0;
          }
        }
        if (best === S.NONE) {
          // 5칸 창 하나라도 완성 가능하면 ONE
          for (let s = 0; s <= 4 && best === S.NONE; s++) {
            let ok = true; for (let i = s; i < s + 5; i++) if (L[i] === 2) { ok = false; break; }
            if (ok) best = S.ONE;
          }
        }
        r = best;
      }
    }
    memo.set(kk, r);
    return r;
  }
  const L = new Array(9);
  for (let id = 0; id < 6561; id++) {
    let v = id;
    for (let p = 0, k = 0; p < 9; p++) {
      if (p === 4) { L[p] = 1; continue; }
      L[p] = v % 3; v = (v / 3) | 0; k++;
    }
    TABLE[id] = classify(L);
  }
})();

// (x,y)에 color를 둔다고 했을 때 네 방향 모양
export function shapesAt(b, x, y, color, out) {
  const n = b.size, cells = b.cells;
  for (let d = 0; d < 4; d++) {
    const dx = DIRS[d][0], dy = DIRS[d][1];
    let id = 0, p = 0;
    for (let k = -4; k <= 4; k++) {
      if (k === 0) continue;
      const xx = x + dx * k, yy = y + dy * k;
      let s;
      if (xx < 0 || yy < 0 || xx >= n || yy >= n) s = 2;
      else { const v = cells[yy * n + xx]; s = v === EMPTY ? 0 : (v === color ? 1 : 2); }
      id += s * POW3[p++];
    }
    out[d] = TABLE[id];
  }
  return out;
}

export const SHAPE_SCORE = [0, 10, 50, 300, 450, 3000, 12000, 100000, 10000000];

// 네 방향 모양으로 점수와 요약
export function scoreShapes(sh, diagBonus = 1) {
  let s = 0, fours = 0, o3 = 0, five = false, open4 = false;
  for (let d = 0; d < 4; d++) {
    const v = sh[d];
    let sc = SHAPE_SCORE[v];
    if (d >= 2 && diagBonus !== 1) sc *= diagBonus;
    s += sc;
    if (v === S.FIVE) five = true;
    else if (v === S.OPEN4) { fours += 2; open4 = true; }
    else if (v === S.FOUR) fours++;
    else if (v === S.THREE_O) o3++;
  }
  if (!five) {
    if (fours >= 2) s += 80000;
    else if (fours >= 1 && o3 >= 1) s += 60000;
    else if (o3 >= 2) s += 25000;
  }
  return { s, fours, o3, five, open4, win: five || fours >= 2 || (fours >= 1 && o3 >= 1) };
}

// 놓을 수 있는 후보 칸 (돌 근처)
export function candidates(b, radius = 2) {
  const out = [], n = b.size;
  if (b.moves.length === 0) {
    const c = (n / 2) | 0;
    if (b.cells[c * n + c] === EMPTY) return [[c, c]];
  }
  for (let i = 0; i < b.cells.length; i++) {
    if (b.cells[i] !== EMPTY || b.near[i] === 0) continue;
    const x = i % n, y = (i / n) | 0;
    if (radius === 1) {
      let ok = false;
      for (let dy = -1; dy <= 1 && !ok; dy++) for (let dx = -1; dx <= 1; dx++) {
        const v = at(b, x + dx, y + dy);
        if (v === BLACK || v === WHITE) { ok = true; break; }
      }
      if (!ok) continue;
    }
    out.push([x, y]);
  }
  if (out.length === 0) for (let i = 0; i < b.cells.length; i++) if (b.cells[i] === EMPTY) { out.push([i % n, (i / n) | 0]); break; }
  return out;
}

// color가 바로 5목을 만들 수 있는 칸들
export function fiveCells(b, color) {
  const out = [], sh = [0, 0, 0, 0];
  for (const [x, y] of candidates(b, 1)) {
    shapesAt(b, x, y, color, sh);
    if (sh[0] === S.FIVE || sh[1] === S.FIVE || sh[2] === S.FIVE || sh[3] === S.FIVE) out.push([x, y]);
  }
  return out;
}

// color가 두면 열린 4(또는 4-4, 4-3 같은 필승)가 되는 칸들 → 상대가 막아야 하는 곳
export function openFourCells(b, color) {
  const out = [], sh = [0, 0, 0, 0];
  for (const [x, y] of candidates(b, 1)) {
    shapesAt(b, x, y, color, sh);
    const r = scoreShapes(sh);
    if (!r.five && (r.open4 || r.fours >= 2)) out.push([x, y]);
  }
  return out;
}

// 방금 둔 돌이 만든 모양 요약 (업적·미션 판정용)
export function moveSummary(b, x, y, color) {
  const sh = [0, 0, 0, 0];
  const i = y * b.size + x, prev = b.cells[i];
  b.cells[i] = EMPTY;
  shapesAt(b, x, y, color, sh);
  b.cells[i] = prev;
  const r = scoreShapes(sh);
  return { ...r, shapes: sh.slice(), double: r.fours >= 2 || (r.fours >= 1 && r.o3 >= 1) || r.o3 >= 2 };
}

// 판 전체 평가: 5칸 창 합산 (color 관점)
const WIN_W = [0, 1, 12, 150, 2500, 1000000];
export function evaluate(b, color) {
  const n = b.size, c = b.cells;
  let mine = 0, theirs = 0;
  for (let d = 0; d < 4; d++) {
    const dx = DIRS[d][0], dy = DIRS[d][1];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const ex = x + dx * 4, ey = y + dy * 4;
      if (ex < 0 || ey < 0 || ex >= n || ey >= n) continue;
      let a = 0, o = 0, bad = false;
      for (let k = 0; k < 5; k++) {
        const v = c[(y + dy * k) * n + x + dx * k];
        if (v === EMPTY) continue;
        if (v === ROCK) { bad = true; break; }
        if (v === color) a++; else o++;
      }
      if (bad || (a && o)) continue;
      if (a) mine += WIN_W[a]; else if (o) theirs += WIN_W[o];
    }
  }
  return mine - theirs * 1.1;
}

// 결정적인 난수 (씨앗)
export function rng32(seed) {
  let a = seed >>> 0 || 1;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
