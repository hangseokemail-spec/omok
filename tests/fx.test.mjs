// 넷 막기 판정과 판 위의 큰 장면: node tests/fx.test.mjs
import assert from 'node:assert/strict';
import { createBoard, play, fiveCells, winLineAt, rng32, isForbidden, blockedFour } from '../js/engine/core.js';
import { makeRule, advance, resolve } from '../js/engine/rules.js';
import { newMagic, castIce, castShield, afterStone } from '../js/engine/magic.js';

// 브라우저가 없는 곳에서도 불러오게 빈 문서를 둔다
globalThis.document = { addEventListener() {} }; globalThis.addEventListener = () => {};
const { SCENES, STARS, pickOther, bossScenes, thawed, skyPoints, BoardFx } = await import('../js/boardfx.js');

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok -', name); };
const put = (b, list, c) => list.forEach(([x, y]) => play(b, x, y, c));
const board = (opp, mine = [], size = 15, rocks = []) => { const b = createBoard(size, rocks); put(b, opp, 2); put(b, mine, 1); return b; };

t('한쪽이 막힌 넷을 막으면 다 막은 것', () => {
  const b = board([[4, 7], [5, 7], [6, 7], [7, 7]], [[3, 7], [8, 7]]), q = blockedFour(b, 8, 7, 1);
  assert.ok(q.full); assert.equal(q.lines.length, 1); assert.deepEqual(q.lines[0].stones, [[4, 7], [5, 7], [6, 7], [7, 7]]); assert.deepEqual(q.lines[0].dir, [1, 0]);
});
t('가운데가 빈 넷도 막기, 대각선과 바위에 막힌 넷도 막기', () => {
  assert.ok(blockedFour(board([[4, 4], [5, 5], [7, 7], [8, 8]], [[6, 6]]), 6, 6, 1).full);
  assert.ok(blockedFour(board([[4, 7], [5, 7], [6, 7], [7, 7]], [[8, 7]], 15, [[3, 7]]), 8, 7, 1).full);
  assert.ok(blockedFour(board([[0, 7], [1, 7], [2, 7], [3, 7]], [[4, 7]]), 4, 7, 1).full);
});
t('양쪽이 열린 넷의 한쪽만 막으면 다 막은 것이 아니다', () => {
  const q = blockedFour(board([[4, 7], [5, 7], [6, 7], [7, 7]], [[8, 7]]), 8, 7, 1);
  assert.equal(q.full, false); assert.deepEqual(q.left, [[3, 7]]);
});
t('셋을 막은 수, 옆에 둔 수, 여섯이 되던 자리, 내가 이긴 수는 막기가 아니다', () => {
  assert.equal(blockedFour(board([[4, 7], [5, 7], [6, 7]], [[7, 7]]), 7, 7, 1), null);
  assert.equal(blockedFour(board([[4, 7], [5, 7], [6, 7], [7, 7]], [[7, 8]]), 7, 8, 1), null);
  assert.equal(blockedFour(board([[2, 7], [3, 7], [4, 7], [6, 7], [7, 7]], [[5, 7]]), 5, 7, 1), null);
  assert.equal(blockedFour(board([[4, 7], [5, 7], [6, 7], [7, 7]], [[8, 3], [8, 4], [8, 5], [8, 6], [8, 7]]), 8, 7, 1), null);
  assert.equal(blockedFour(board([[4, 7]], []), 9, 9, 1), null);
});
t('아무렇게나 둔 판 1200개에서 게임이 세는 막기와 똑같이 판정한다', () => {
  const r = rng32(77); let hits = 0;
  for (let n = 0; n < 1200; n++) {
    const b = createBoard(9); let c = 1;
    for (let k = 0; k < 45; k++) {
      const x = (r() * 9) | 0, y = (r() * 9) | 0; if (b.cells[y * 9 + x] || isForbidden(b, x, y, c)) continue;
      const was = fiveCells(b, 3 - c).some(p => p[0] === x && p[1] === y); play(b, x, y, c);
      const q = blockedFour(b, x, y, c), won = !!winLineAt(b, x, y);
      assert.equal(!!q, was && !won); if (q) { hits++; assert.equal(q.full, fiveCells(b, 3 - c).length === 0); }
      if (won) break; c = 3 - c;
    }
  }
  assert.ok(hits > 60, `막기 ${hits}번`);
});
t('장면 고르기: 바로 앞 모양은 피하고 셋이 고루 나온다', () => {
  const r = rng32(5), n = [0, 0, 0]; let last = null;
  for (let i = 0; i < 900; i++) { const k = pickOther(3, last, r()); assert.ok(k >= 0 && k < 3); assert.notEqual(k, last); n[k]++; last = k; }
  assert.ok(Math.min(...n) > 220);
});
t('보스 규칙: 떨어짐·튕김·떠남·덮임·걷힘·미끄러짐·버팀을 빠짐없이 고른다', () => {
  const seen = new Set();
  for (const kind of ['acorn', 'ink', 'jelly']) for (let s = 1; s <= 12; s++) {
    const b = createBoard(11), rng = rng32(s * 7 + 1); let q = makeRule(kind, b, s), c = 1;
    for (let k = 0; k < 40; k++) {
      let x = (rng() * 11) | 0, y = (rng() * 11) | 0; if (q.warn && kind === 'acorn' && rng() < .4) ({ x, y } = q.warn);
      const m = resolve(q, b, x, y); if (!m.ok) continue; play(b, m.x, m.y, c); c = 3 - c; const was = q; q = advance(q, b);
      const L = bossScenes(was, q, m, m.slid ? [x, y] : null); L.forEach(([n]) => { assert.ok(SCENES[n]); seen.add(n); });
      if (q.fell) assert.ok(L.some(([n]) => n === kind)); if (m.slid) assert.equal(L[0][0], 'jelly');
      if (was.on && !q.on) assert.ok(L.some(([n]) => n === kind + 'go'));
    }
  }
  assert.deepEqual([...seen].sort(), ['acorn', 'acorngo', 'acornoff', 'ink', 'inkgo', 'jelly', 'jellystop']);
  assert.deepEqual(bossScenes(null, null, { x: 1, y: 1 }, null), []);
});
t('녹은 얼음 칸: 때가 되어 녹은 것과 방패가 녹인 것', () => {
  const b = board([[5, 5]], [[7, 7]]); let m = castIce(newMagic(), b, 1, [6, 5]).m; assert.deepEqual(thawed(newMagic(), m), []);
  const a = afterStone(m), s = castShield(a, b, 2, [5, 5]).m; assert.deepEqual(thawed(a, s), [[6, 5]]);
  let z = m; for (let i = 0; i < 4; i++) { const p = z; z = afterStone(z); assert.deepEqual(thawed(p, z), i === 3 ? [[6, 5]] : []); }
  assert.deepEqual(thawed(null, null), []);
});
// 그리기 흉내: 숫자가 아닌 좌표와 음수 반지름을 잡아낸다
function fakeCtx() {
  let calls = 0, depth = 0;
  const chk = (name, a) => { calls++; for (const v of a) if (typeof v === 'number') assert.ok(Number.isFinite(v), name + ' ' + a); if (name === 'arc') assert.ok(a[2] >= 0); if (name === 'ellipse') assert.ok(a[2] >= 0 && a[3] >= 0); if (name === 'createRadialGradient') assert.ok(a[2] >= 0 && a[5] >= 0); };
  return new Proxy({}, { get: (o, k) => k === 'calls' ? calls : k === 'depth' ? depth : k in o ? o[k] : (...a) => { chk(k, a); if (k === 'save') depth++; if (k === 'restore') { depth--; assert.ok(depth >= 0); } return { addColorStop() {} }; }, set: (o, k, v) => { if (typeof v === 'number') assert.ok(Number.isFinite(v), String(k)); o[k] = v; return true; } });
}
t('모든 장면의 모든 모양이 처음부터 끝까지 오류 없이 그려진다', () => {
  const b = createBoard(15), pos = i => (i + .5) * 24, view = { px: 360, cell: 24, b, pos, rule: makeRule('jelly', b, 3), acornAt() {}, inkAt() {} };
  const D = { strike: { x: 7, y: 7, at: 95, fall: true, mine: true, dir: [1, 1], stones: [[6, 6], [5, 5], [8, 8], [9, 9]] }, jelly: { x: 7, y: 7, from: [6, 7] }, wind: { x: 7, y: 7, from: [6, 6] }, thaw: { cells: [[3, 3], [4, 4]] } };
  for (const [name, s] of Object.entries(SCENES)) for (let v = 0; v < s.n; v++) for (const ms of s.ms) for (const win of [true, false]) {
    const d = name === 'stars' ? { line: [[3, 9], [4, 9], [5, 9], [6, 9], [7, 9]], win } : D[name] || { x: 7, y: 7 };
    const q = { name, s, d, v, ms, seed: 12.3, view, c: 24, land: s.land ? s.land(v) : 0, P: pos, X: d.x == null ? 0 : pos(d.x), Y: d.y == null ? 0 : pos(d.y) }, g = fakeCtx(); let drew = 0;
    for (let el = 0; el < ms; el += 17) { q.el = el; q.k = el / ms; for (const p of ['under', 'mid', 'over']) if (s[p]) { s[p](g, q); assert.equal(g.depth, 0); } if (s.hit) { const [at, pw] = s.hit(q); assert.ok(pw <= 6 && at >= 0 && at < ms); } if (s.move) for (const [x, y] of [[7, 7], [6, 6], [2, 9]]) { const m = s.move(q, x, y); if (m) assert.ok(m.every(Number.isFinite)); } }
    drew = g.calls; assert.ok(drew > 20, name);
  }
});
t('별자리는 세 가지이고, 판 안에서 이긴 줄 반대쪽에 뜬다', () => {
  assert.equal(new Set(STARS.map(s => s.name)).size, 3);
  for (const s of STARS) { assert.ok(s.pts.length >= 5); s.links.flat().forEach(i => assert.ok(s.pts[i])); }
  for (let v = 0; v < 3; v++) for (const y of [1, 13]) for (const win of [true, false]) for (let el = 0; el < 3300; el += 60) {
    const p = skyPoints({ v, d: { win, line: [0, 1, 2, 3, 4].map(x => [x, y]) }, view: { px: 360, b: { size: 15 } } }, el);
    for (const [a, c] of p) assert.ok(a > 8 && a < 352 && c > 8 && c < 352); const mid = p.reduce((s, a) => s + a[1], 0) / p.length; assert.ok(y > 7 ? mid < 180 : mid > 180);
  }
});
t('잘못된 장면은 그 장면만 버리고, 치우면 아무것도 남지 않는다', () => {
  const el = () => ({ style: {}, remove() { this.gone = true; }, getContext: () => fakeCtx(), getBoundingClientRect: () => ({ left: 10, right: 370, top: 100, bottom: 460 }) });
  globalThis.document.createElement = el; globalThis.innerWidth = 380; globalThis.innerHeight = 700; globalThis.devicePixelRatio = 2;
  const view = { wrap: { style: {}, appendChild() {} }, cv: { ...el(), offsetLeft: 0, offsetTop: 0 }, px: 360, cell: 24, b: createBoard(15), pos: i => i * 24, kick() {}, acornAt() { throw new Error('일부러'); }, inkAt() {} };
  const fx = new BoardFx(view), warn = console.warn; let said = 0; console.warn = () => said++;
  fx.play('acorn', { x: 5, y: 5 }, { v: 0 }); fx.play('strike', { x: 5, y: 5, at: 95, mine: true, fall: true, dir: [1, 0], stones: [] });
  fx.tick(performance.now() + 100); console.warn = warn;
  assert.equal(said, 1); assert.deepEqual(fx.list.map(q => q.name), ['strike']);
  fx.tick(performance.now() + 115); fx.clear(); assert.equal(fx.list.length, 0); assert.equal(view.wrap.style.transform || '', ''); assert.ok(fx.cv.hidden);
  for (let i = 0; i < 9; i++) fx.play('ice', { x: 3, y: 3 }); assert.ok(fx.list.length <= 5); assert.equal(fx.tick(performance.now() + 9000), false);
  assert.doesNotThrow(() => fx.play('없는 장면')); fx.destroy(); assert.ok(fx.cv.gone);
});
console.log(`\n큰 장면 ${pass}개 통과`);
process.exit(0);
