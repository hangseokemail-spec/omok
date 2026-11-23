// 11칸(가운데 ±5) 모양 판정 표를 미리 계산해 js/engine/table.js로 저장한다.
// 일반룰: 정확히 5개만 오목(6목 이상은 무효). 값은 S 코드(0~8), 4비트씩 두 칸을 한 바이트에 담는다.
import { writeFileSync } from 'node:fs';
const S = { NONE: 0, ONE: 1, TWO_C: 2, TWO_O: 3, THREE_C: 4, THREE_O: 5, FOUR: 6, OPEN4: 7, FIVE: 8 };
const N = 11, C = 5, SIZE = 3 ** 10;
const memo = new Map();
const runLen = (L, i) => { let a = i, z = i; while (a > 0 && L[a - 1] === 1) a--; while (z < N - 1 && L[z + 1] === 1) z++; return z - a + 1; };
const fiveAt = L => runLen(L, C) === 5;
const fiveCells = L => { let k = 0; for (let e = 0; e < N; e++) if (L[e] === 0) { L[e] = 1; if (fiveAt(L)) k++; L[e] = 0; } return k; };
function classify(L) {
  const kk = L.join('');
  if (memo.has(kk)) return memo.get(kk);
  let r;
  if (fiveAt(L)) r = S.FIVE;
  else if (runLen(L, C) > 5) r = S.NONE; // 이미 6목 이상: 오목이 될 수 없음
  else {
    const f = fiveCells(L);
    if (f >= 2) r = S.OPEN4;
    else if (f === 1) r = S.FOUR;
    else {
      let best = S.NONE;
      for (let e = 0; e < N && best < S.THREE_O; e++) if (L[e] === 0) {
        L[e] = 1;
        if (runLen(L, C) <= 5 && !fiveAt(L)) { const f2 = fiveCells(L); if (f2 >= 2) best = Math.max(best, S.THREE_O); else if (f2 === 1) best = Math.max(best, S.THREE_C); }
        L[e] = 0;
      }
      if (best === S.NONE) for (let e = 0; e < N && best < S.TWO_O; e++) if (L[e] === 0) {
        L[e] = 1;
        const c2 = classify(L);
        if (c2 === S.THREE_O) best = Math.max(best, S.TWO_O); else if (c2 === S.THREE_C) best = Math.max(best, S.TWO_C);
        L[e] = 0;
      }
      if (best === S.NONE) for (let s = 1; s <= 5 && best === S.NONE; s++) { let ok = true; for (let i = s; i < s + 5; i++) if (L[i] === 2) { ok = false; break; } if (ok) best = S.ONE; }
      r = best;
    }
  }
  memo.set(kk, r); return r;
}
const out = new Uint8Array(SIZE);
const L = new Array(N);
for (let id = 0; id < SIZE; id++) {
  let v = id;
  for (let p = 0; p < N; p++) { if (p === C) { L[p] = 1; continue; } L[p] = v % 3; v = (v / 3) | 0; }
  out[id] = classify(L);
}
const packed = new Uint8Array(Math.ceil(SIZE / 2));
for (let i = 0; i < SIZE; i++) packed[i >> 1] |= out[i] << ((i & 1) * 4);
const b64 = Buffer.from(packed).toString('base64');
writeFileSync(new URL('../js/engine/table.js', import.meta.url), `// tools/build-table.mjs가 만든 파일 — 직접 고치지 마세요.
// 11칸 창(가운데 ±5)의 모양 코드, 일반룰(정확히 5목만 승리). 4비트 두 개씩 한 바이트.
const B64 = '${b64}';
export function loadTable() {
  const bin = typeof atob === 'function' ? atob(B64) : Buffer.from(B64, 'base64').toString('binary');
  const t = new Int8Array(${SIZE});
  for (let i = 0; i < ${SIZE}; i++) t[i] = (bin.charCodeAt(i >> 1) >> ((i & 1) * 4)) & 15;
  return t;
}
`);
const count = {}; for (const v of out) count[v] = (count[v] || 0) + 1;
console.log('표 크기', SIZE, '저장 크기', b64.length, '분포', JSON.stringify(count));
