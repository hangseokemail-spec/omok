// 보스 규칙·마법 오목·무르기 기록·난이도 값: node tests/rules.test.mjs
import { judgeAbsent, knowsSize } from '../js/online.js';
import assert from 'node:assert/strict';
import { SIZES, sizeOf, createBoard, play, undo, winLineAt, isForbidden, boardState, boardFromState, emptyCount, rng32, BLACK, WHITE, EMPTY } from '../js/engine/core.js';
import { chooseMove, hint } from '../js/engine/ai.js';
import { paramsForStage, anchorPos, stagePos } from '../js/engine/levels.js';
import { makeRule, advance, replayRule, resolve, bansOf, viewOf, slideInto, STAGE_RULE } from '../js/engine/rules.js';
import { newMagic, castWind, castShield, castIce, stoneWhy, afterStone, isIce, windTargets, moveStone, ICE_PLIES } from '../js/engine/magic.js';
import { stageInfo } from '../js/data.js';
import { Game } from '../js/game.js';

let pass = 0;
const t = async (name, fn) => { await fn(); pass++; console.log('ok -', name); };
const put = (b, list, c) => list.forEach(([x, y]) => play(b, x, y, c));

await t('보스 규칙은 10·20·30단계에만 있다', () => {
  for (let n = 1; n <= 100; n++) assert.equal(stageInfo(n).rule || null, { 10: 'acorn', 20: 'ink', 30: 'jelly' }[n] || null);
  assert.deepEqual(STAGE_RULE, { 10: 'acorn', 20: 'ink', 30: 'jelly' });
});

await t('도토리: 두 수 앞에서 예고하고, 두 수 동안 막고, 다시 풀린다', () => {
  const b = createBoard(11); let r = makeRule('acorn', b, 5);
  const seq = [[5, 5, 1], [5, 6, 2], [6, 5, 1], [7, 5, 2], [4, 5, 1], [3, 5, 2], [6, 6, 1], [4, 4, 2]];
  const log = [];
  for (const [x, y, c] of seq) { if (!resolve(r, b, x, y).ok) continue; play(b, x, y, c); r = advance(r, b); log.push([b.moves.length, !!r.warn, !!r.on]); }
  assert.deepEqual(log.slice(0, 5), [[1, false, false], [2, false, false], [3, false, false], [4, true, false], [5, true, false]]);
  assert.equal(log[5][1], false);
  // 예고한 자리에 먼저 돌을 두면 도토리는 튕겨 나간다
  const b2 = createBoard(11); let q = makeRule('acorn', b2, 5);
  for (const [x, y, c] of seq.slice(0, 4)) { play(b2, x, y, c); q = advance(q, b2); }
  const w = q.warn; play(b2, w.x, w.y, 1); q = advance(q, b2); play(b2, 0, 0, 2); q = advance(q, b2);
  assert.equal(q.on, null);
  // 안 두면 떨어져서 막고, 두 수 뒤에 풀린다
  const b3 = createBoard(11); let z = makeRule('acorn', b3, 5);
  for (const [x, y, c] of seq.slice(0, 4)) { play(b3, x, y, c); z = advance(z, b3); }
  play(b3, 0, 0, 1); z = advance(z, b3); play(b3, 10, 10, 2); z = advance(z, b3);
  assert.ok(z.on); assert.equal(resolve(z, b3, z.on.x, z.on.y).why, 'acorn');
  const spot = z.on; play(b3, 0, 10, 1); z = advance(z, b3); assert.ok(z.on); play(b3, 10, 0, 2); z = advance(z, b3);
  assert.equal(z.on, null); assert.ok(resolve(z, b3, spot.x, spot.y).ok);
});

await t('먹물: 3×3을 덮는 동안 아무도 못 두고 AI가 보는 판에서도 그 돌이 빠진다', () => {
  const b = createBoard(15); let r = makeRule('ink', b, 3);
  for (const [x, y, c] of [[7, 7, 1], [8, 7, 2], [7, 8, 1], [7, 6, 2], [6, 8, 1], [8, 8, 2]]) { play(b, x, y, c); r = advance(r, b); }
  assert.ok(r.on);
  assert.equal(bansOf(r, b).length, 9);
  const st = boardState(b), v = viewOf(r, st);
  assert.ok(v.moves.length < st.moves.length); assert.equal(st.moves.length, 6);
  for (const [x, y] of bansOf(r, b)) { assert.equal(resolve(r, b, x, y).why, 'ink'); assert.ok(!v.moves.some(m => m[0] === x && m[1] === y)); }
});

await t('젤리: 화살표 쪽으로 한 칸만 미끄러지고, 옆이 차 있으면 그 자리에 선다', () => {
  const b = createBoard(15), r = makeRule('jelly', b, 9);
  assert.equal(r.jelly.length, 8);
  for (const j of r.jelly) {
    const q = resolve(r, b, j.x, j.y);
    assert.ok(q.slid); assert.deepEqual([q.x, q.y], [j.x + j.dx, j.y + j.dy]);
    assert.ok(!r.jelly.some(k => k.x === q.x && k.y === q.y), '젤리에서 젤리로 이어지지 않는다');
    assert.deepEqual(slideInto(r, b, q.x, q.y), [j.x, j.y]);
  }
  const j = r.jelly[0]; play(b, j.x + j.dx, j.y + j.dy, 1);
  assert.deepEqual(resolve(r, b, j.x, j.y), { ok: true, x: j.x, y: j.y, slid: false });
});

await t('다시 두기에서도 규칙 상태가 똑같이 나온다', () => {
  for (const kind of ['acorn', 'ink', 'jelly']) {
    const rnd = rng32(77), b = createBoard(15); let r = makeRule(kind, b, 12);
    for (let i = 0; i < 40; i++) { let x, y; do { x = (rnd() * 15) | 0; y = (rnd() * 15) | 0; } while (!resolve(r, b, x, y).ok); const q = resolve(r, b, x, y); play(b, q.x, q.y, 1 + i % 2); r = advance(r, b); }
    assert.deepEqual(replayRule(kind, 12, 15, [], b.moves, createBoard, play), r);
  }
});

await t('AI는 세 보스 규칙을 어기지 않는다(보스끼리 끝까지 18판)', () => {
  for (const [n, kind] of Object.entries(STAGE_RULE)) for (let seed = 1; seed <= 6; seed++) {
    const info = stageInfo(+n), b = createBoard(info.size), rnd = rng32(seed * 91 + +n); let r = makeRule(kind, b, seed), c = 1, seen = 0;
    for (let ply = 0; ply < 90; ply++) {
      const P = { ...paramsForStage(+n, info.foe.personality, rnd(), 0, info.rule), time: 200 }, bans = bansOf(r, b);
      let m = chooseMove(boardFromState(viewOf(r, boardState(b))), c, P, seed * 991 + ply, bans);
      if (!m) break;
      if (bans.length) seen++;
      const q = resolve(r, b, m.x, m.y);
      assert.ok(q.ok && !q.slid, `${n}단계 ${ply}수 ${q.why}`);
      if (isForbidden(b, m.x, m.y, c)) { assert.equal(kind, 'ink', '가려진 돌이 없는데 쌍삼'); m = chooseMove(b, c, P, 1, bans); }
      play(b, m.x, m.y, c); if (winLineAt(b, m.x, m.y)) break;
      r = advance(r, b); c = 3 - c;
    }
    assert.ok(seen > 0, '규칙이 한 번은 나왔다');
  }
});

await t('힌트도 막힌 칸을 가리키지 않고 판을 그대로 돌려준다', () => {
  const b = createBoard(15); put(b, [[5, 7], [6, 7], [7, 7], [8, 7]], BLACK); put(b, [[4, 7]], WHITE);
  const before = b.cells.slice(), h = hint(b, BLACK, [[9, 7]]);
  assert.ok(!(h.x === 9 && h.y === 7)); assert.deepEqual(b.cells, before);
});

await t('바람: 내 돌만 옆 칸으로, 다섯을 완성할 수는 없다', () => {
  const b = createBoard(15); put(b, [[3, 7], [4, 7], [5, 7], [6, 7], [8, 8]], BLACK); put(b, [[2, 7]], WHITE);
  const m = newMagic();
  assert.equal(castWind(m, b, BLACK, [8, 8], [7, 7]).why, 'five');
  assert.equal(castWind(m, b, BLACK, [2, 7], [2, 6]).why, 'notmine');
  assert.equal(castWind(m, b, BLACK, [8, 8], [10, 8]).why, 'far');
  assert.ok(!windTargets(m, b, BLACK, [8, 8]).some(([x, y]) => x === 7 && y === 7));
  const n0 = b.moves.length, r = castWind(m, b, BLACK, [8, 8], [8, 7]);
  assert.ok(r.ok); assert.equal(b.moves.length, n0); assert.equal(b.cells[7 * 15 + 8], BLACK); assert.equal(b.cells[8 * 15 + 8], EMPTY);
  assert.equal(castWind(r.m, b, BLACK, [8, 7], [8, 8]).why, 'used');
  // 마법을 쓴 차례에는 돌로도 다섯을 못 만든다. 다음 차례에는 된다
  const b2 = createBoard(15); put(b2, [[3, 7], [4, 7], [5, 7], [6, 7], [10, 2]], BLACK); put(b2, [[2, 7]], WHITE);
  const r2 = castWind(newMagic(), b2, BLACK, [10, 2], [10, 3]);
  assert.equal(stoneWhy(r2.m, b2, BLACK, 7, 7), 'five'); assert.equal(stoneWhy(afterStone(r2.m), b2, BLACK, 7, 7), null);
});
await t('여섯에서 돌을 빼 다섯을 만드는 바람도 막는다', () => {
  const b = createBoard(15); put(b, [[3, 7], [4, 7], [5, 7], [6, 7], [7, 7], [8, 7]], BLACK);
  assert.equal(castWind(newMagic(), b, BLACK, [8, 7], [8, 8]).why, 'five');
  moveStone(b, [8, 7], [9, 9]); assert.equal(b.moves.length, 6);
});
await t('얼음: 상대가 두 번 두는 동안 막고 내 차례에 녹는다', () => {
  const b = createBoard(15); play(b, 7, 7, 1);
  let m = castIce(newMagic(), b, WHITE, [8, 8]).m;
  assert.equal(stoneWhy(m, b, WHITE, 8, 8), 'ice');
  const turns = [];
  for (let i = 0; i < ICE_PLIES; i++) { turns.push([1 + (i + 1) % 2, isIce(m, 8, 8)]); m = afterStone(m); }
  assert.deepEqual(turns, [[2, true], [1, true], [2, true], [1, true]]);
  assert.ok(!isIce(m, 8, 8)); // 다섯 번째는 얼린 사람(백) 차례
  assert.equal(castIce(m, b, WHITE, [9, 9]).why, 'used');
});
await t('방패: 둘레 여덟 칸은 상대가 못 얼리고, 이미 언 칸은 녹는다', () => {
  const b = createBoard(15); play(b, 7, 7, 1); play(b, 3, 3, 2);
  let m = castShield(newMagic(), b, BLACK, [7, 7]).m;
  assert.equal(castIce(m, b, BLACK, [1, 1]).why, 'used'); // 한 차례에 마법은 하나
  m = afterStone(m);
  assert.equal(castIce(m, b, WHITE, [8, 8]).why, 'shield'); assert.ok(castIce(m, b, WHITE, [9, 9]).ok);
  let k = afterStone(castIce(newMagic(), b, WHITE, [8, 8]).m);
  assert.ok(isIce(k, 8, 8)); k = castShield(k, b, BLACK, [7, 7]).m; assert.ok(!isIce(k, 8, 8));
  assert.equal(castShield(newMagic(), b, BLACK, [3, 3]).why, 'notmine');
});

const two = (o = {}) => new Game({ mode: 'local', size: 15, players: { 1: { kind: 'human', name: '가' }, 2: { kind: 'human', name: '나' } }, undoMax: -1, ...o });
await t('시작 연출이 끝나기 전에는 돌이 놓이지 않는다', () => {
  const g = two(); assert.equal(g.humanCell(7, 7), false); g.start(); assert.equal(g.humanCell(7, 7), true); g.over = true;
});
await t('무르면 막기·열린 3 기록도 함께 돌아간다', () => {
  const g = two(); g.start();
  for (const [x, y] of [[3, 3], [7, 7], [3, 9], [8, 7], [12, 3], [9, 7], [12, 9], [10, 7]]) assert.ok(g.humanCell(x, y));
  assert.equal(g.stats(2).open3, 1);
  g.humanCell(11, 7); assert.equal(g.stats(1).blocks4, 1);
  g.undo(); assert.equal(g.stats(1).blocks4, 0); g.humanCell(11, 7); g.undo(); assert.equal(g.stats(1).blocks4, 0);
  g.undo(); g.undo(); assert.equal(g.stats(2).open3, 1); g.undo(); assert.equal(g.stats(2).open3, 0);
  assert.equal(g.stats(1).myStones, 3); assert.equal(g.stats(2).myStones, 2); assert.equal(g.turn, 2); g.over = true;
});
await t('마법 오목: 마법도 한 번에 하나씩 무를 수 있다', () => {
  const g = two({ magic: true }); g.start(); g.humanCell(7, 7); g.humanCell(8, 8);
  assert.equal(g.cast('wind', [7, 7], [7, 6]), null); assert.equal(g.b.cells[6 * 15 + 7], 1);
  assert.equal(g.cast('ice', [9, 9]), 'used'); assert.equal(g.turn, 1);
  g.undo(); assert.equal(g.b.cells[7 * 15 + 7], 1); assert.equal(g.spells.used[1].wind, undefined); assert.equal(g.turn, 1);
  assert.equal(g.cast('ice', [9, 9]), null); assert.equal(g.humanCell(9, 9), false); assert.ok(g.humanCell(6, 6)); assert.equal(g.humanCell(9, 9), false); g.over = true;
});
await t('단계 난이도: 기준점은 계속 오르고, 비켜 놓는 값은 정해 둔 단계뿐', () => {
  for (let s = 1; s <= 100; s++) { const d = stagePos(s) - anchorPos(s); if ([69, 79, 89, 99].includes(s)) assert.notEqual(d, 0); else assert.equal(d, 0); }
  assert.notDeepEqual(paramsForStage(20, 'balanced', 0.5, 0, 'ink'), paramsForStage(20, 'balanced', 0.5));
  const P = paramsForStage(1, 'calm', 0.5); assert.equal(P.pBlock4, 1); assert.equal(P.pBlock3, 1);
  assert.ok(paramsForStage(1, 'calm', 0.5, 1.2).mistake >= P.mistake);
});
await t('온라인 연결 끊김: 둘이 함께 적어도 먼저 적은 한쪽만 이긴다', () => {
  const list = [{ k: 'a', t: 'mv', by: 'p1', ts: 1 }, { k: 'c', t: 'dc', by: 'p2', ts: 50 }, { k: 'b', t: 'dc', by: 'p1', ts: 50 }];
  assert.equal(judgeAbsent(list, 'p1'), 'me'); assert.equal(judgeAbsent(list, 'p2'), 'opp');
  assert.equal(judgeAbsent([list[2]], 'p1'), 'gone'); assert.equal(judgeAbsent([{ k: 'a', t: 'ping', by: 'p1', ts: 40 }, list[2]], 'p1'), 'gone'); assert.equal(judgeAbsent([], 'p1'), null);
});
await t('옛 저장 기록: 별·보스·업적·점수·장식이 그대로이고, 잠긴 앞 단계만 열린다', async () => {
  const old = { pid: 'p1', name: '시험', avatar: '🐰', xp: 77, level: 23, boxes: 2, favScenes: ['snow'],
    stages: { 1: { stars: 3, wins: 4 }, 2: { stars: 1, wins: 1 }, 10: { stars: 2, wins: 1 }, 20: { stars: 3, wins: 2 } }, bosses: [1, 2],
    achievements: { first: '2026-12-01' }, unlocked: { stone: ['classic', 'candy'], title: ['새내기'] }, equip: { stone: 'candy' },
    rating: { r: 1234, games: 31, step: 9, wins: 20, losses: 11 }, stats: { games: 140, wins: 90, blocks4: 55 }, stageLoss: { 21: 2 }, lessons: [1, 2] };
  const keep = JSON.parse(JSON.stringify(old));
  globalThis.localStorage = { getItem: () => JSON.stringify({ deviceId: 'd', active: 'p1', settings: { bgm: 0.2 }, profiles: { p1: old } }), setItem() {} };
  const { S } = await import('../js/store.js'), p = S.profiles.p1;
  for (const k of ['xp', 'level', 'boxes', 'favScenes', 'bosses', 'achievements', 'stageLoss', 'lessons']) assert.deepEqual(p[k], keep[k]);
  for (const [n, v] of Object.entries(keep.stages)) assert.deepEqual(p.stages[n], v);
  for (const k of ['rating', 'stats', 'equip', 'unlocked']) for (const [q, v] of Object.entries(keep[k])) assert.deepEqual(p[k][q], v);
  assert.equal(p.stages[15].skipped, true); assert.equal(p.stages[15].stars, 0); assert.equal(p.stages[21], undefined); assert.equal(S.settings.bgm, 0.2);
});
await t('판 크기: 13·15·19만 받고 모르는 값은 15, 모든 단계가 세 크기에서 준비된다', async () => {
  const { stageSetup } = await import('../js/data.js');
  assert.deepEqual([13, 15, 19, '19', 11, 9, 0, 1000, null, undefined, 'x'].map(sizeOf), [13, 15, 19, 19, 15, 15, 15, 15, 15, 15, 15]);
  assert.deepEqual([{ v: 3 }, { v: 2 }, {}, null].map(knowsSize), [true, false, false, false]);
  assert.equal(stageInfo(1).size, 15);
  for (const n of SIZES) for (let st = 1; st <= 100; st++) {
    const info = stageInfo(st, n), { rocks, pre } = stageSetup(info, rng32(st * 7919 + 13));
    assert.equal(info.size, n);
    for (const [x, y] of [...rocks, ...pre]) assert.ok(x >= 0 && y >= 0 && x < n && y < n);
    if (info.rule) assert.ok(replayRule(info.rule, st, n, rocks, pre, createBoard, play));
  }
});
console.log(`\n규칙·마법 ${pass}개 통과`);
process.exit(0);
