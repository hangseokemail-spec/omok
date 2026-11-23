// node tests/engine.test.mjs
import assert from 'node:assert/strict';
import { createBoard, play, undo, winLineAt, shapesAt, S, fiveCells, openFourCells, moveSummary, BLACK, WHITE, boardFromState, boardState, isForbidden, rng32 } from '../js/engine/core.js';
import { chooseMove, findVCF, hint, review } from '../js/engine/ai.js';
import { paramsForStage, anchorPos } from '../js/engine/levels.js';

let pass = 0;
const t = (name, fn) => { fn(); pass++; console.log('ok -', name); };
const put = (b, list, c) => list.forEach(([x, y]) => play(b, x, y, c));

t('가로 5목 승리, 6목은 무효(일반룰)', () => {
  const b = createBoard(15);
  put(b, [[3, 7], [4, 7], [5, 7], [6, 7], [7, 7]], BLACK);
  assert.equal(winLineAt(b, 7, 7).color, BLACK);
  assert.equal(winLineAt(b, 7, 7).line.length, 5);
  play(b, 8, 7, BLACK);
  assert.equal(winLineAt(b, 8, 7), null);
});

t('6목이 되는 자리는 5목 자리가 아님', () => {
  const b = createBoard(15);
  put(b, [[2, 7], [3, 7], [4, 7], [5, 7], [7, 7]], BLACK);
  assert.deepEqual(fiveCells(b, BLACK).map(p => p.join(',')), ['1,7']);
});

t('쌍삼(3-3)은 흑백 모두 금지, 4-3·4-4·막힌 3은 허용', () => {
  let b = createBoard(15); put(b, [[6, 7], [7, 7], [8, 5], [8, 6]], BLACK);
  assert.ok(isForbidden(b, 8, 7, BLACK));
  b = createBoard(15); put(b, [[6, 7], [7, 7], [8, 5], [8, 6]], WHITE);
  assert.ok(isForbidden(b, 8, 7, WHITE));
  b = createBoard(15); put(b, [[5, 7], [6, 7], [8, 4], [8, 5]], BLACK);
  assert.ok(isForbidden(b, 8, 7, BLACK), '띈 3이 섞인 3-3');
  b = createBoard(15); put(b, [[5, 7], [6, 7], [7, 7], [8, 5], [8, 6]], BLACK);
  assert.ok(!isForbidden(b, 8, 7, BLACK), '4-3');
  b = createBoard(15); put(b, [[6, 7], [7, 7], [8, 5], [8, 6]], BLACK); play(b, 5, 7, WHITE);
  assert.ok(!isForbidden(b, 8, 7, BLACK), '한쪽 막힌 3');
  b = createBoard(15); put(b, [[5, 7], [6, 7], [7, 7], [8, 4], [8, 5], [8, 6]], BLACK); put(b, [[4, 7], [8, 3]], WHITE);
  assert.ok(!isForbidden(b, 8, 7, BLACK), '4-4');
});

t('AI는 쌍삼 자리에 두지 않는다', () => {
  // 흑이 둘 수 있는 가장 좋은 자리가 3-3뿐인 모양
  const b = createBoard(15); put(b, [[6, 7], [7, 7], [8, 5], [8, 6]], BLACK); put(b, [[0, 0], [14, 14], [0, 14], [14, 0]], WHITE);
  for (let s = 1; s <= 20; s++) { const m = chooseMove(b, BLACK, paramsForStage(90), s); assert.ok(!(m.x === 8 && m.y === 7), '금수에 둠'); }
});

t('대각선 5목', () => {
  const b = createBoard(15);
  put(b, [[2, 2], [3, 3], [4, 4], [5, 5], [6, 6]], WHITE);
  assert.equal(winLineAt(b, 4, 4).color, WHITE);
  const b2 = createBoard(15);
  put(b2, [[10, 2], [9, 3], [8, 4], [7, 5], [6, 6]], BLACK);
  assert.ok(winLineAt(b2, 6, 6));
});

t('4개는 승리 아님', () => {
  const b = createBoard(15);
  put(b, [[3, 7], [4, 7], [5, 7], [6, 7]], BLACK);
  assert.equal(winLineAt(b, 6, 7), null);
});

t('모양 판정: 열린 4 / 막힌 4 / 열린 3 / 가짜 3', () => {
  const sh = [0, 0, 0, 0];
  let b = createBoard(15);
  put(b, [[4, 7], [5, 7], [6, 7]], BLACK);
  shapesAt(b, 7, 7, BLACK, sh); assert.equal(sh[0], S.OPEN4);
  play(b, 3, 7, WHITE);
  shapesAt(b, 7, 7, BLACK, sh); assert.equal(sh[0], S.FOUR);
  b = createBoard(15);
  put(b, [[5, 7], [6, 7]], BLACK);
  shapesAt(b, 7, 7, BLACK, sh); assert.equal(sh[0], S.THREE_O);
  b = createBoard(15);
  put(b, [[4, 7], [8, 7]], WHITE); put(b, [[5, 7], [6, 7]], BLACK);
  shapesAt(b, 7, 7, BLACK, sh); // O X X [X] O → 막힌 셋, 5칸이 안 됨
  assert.ok(sh[0] < S.THREE_O);
  b = createBoard(15);
  put(b, [[5, 7], [7, 7]], BLACK); // _X_[X]? 띈 3 확인: 5,6?,7 → 6에 두면
  shapesAt(b, 6, 7, BLACK, sh); assert.equal(sh[0], S.THREE_O);
});

t('벽에 붙은 4는 막힌 4', () => {
  const sh = [0, 0, 0, 0];
  const b = createBoard(15);
  put(b, [[0, 3], [1, 3], [2, 3]], BLACK);
  shapesAt(b, 3, 3, BLACK, sh); assert.equal(sh[0], S.FOUR);
});

t('fiveCells / openFourCells', () => {
  const b = createBoard(15);
  put(b, [[4, 7], [5, 7], [6, 7], [7, 7]], BLACK);
  assert.equal(fiveCells(b, BLACK).length, 2);
  const b2 = createBoard(15);
  put(b2, [[5, 7], [6, 7], [7, 7]], WHITE);
  assert.ok(openFourCells(b2, WHITE).length >= 2);
});

t('moveSummary: 4-3 양수겸장 감지', () => {
  const b = createBoard(15);
  put(b, [[4, 7], [5, 7], [6, 7]], BLACK); // 가로 셋(한쪽 막힘)
  play(b, 3, 7, WHITE);
  put(b, [[7, 5], [7, 6]], BLACK); // 세로 둘
  play(b, 7, 7, BLACK);
  const s = moveSummary(b, 7, 7, BLACK);
  assert.ok(s.double, 'double threat');
});

t('undo와 해시 복원', () => {
  const b = createBoard(15);
  const h = [b.hash1, b.hash2];
  play(b, 7, 7, BLACK); play(b, 8, 8, WHITE); undo(b); undo(b);
  assert.deepEqual([b.hash1, b.hash2], h);
  assert.equal(b.near[7 * 15 + 7], 0);
});

t('상태 직렬화 왕복', () => {
  const b = createBoard(15, [[1, 1]]);
  play(b, 7, 7, BLACK); play(b, 7, 8, WHITE);
  const b2 = boardFromState(boardState(b));
  assert.deepEqual(Array.from(b2.cells), Array.from(b.cells));
});

t('VCF 찾기', () => {
  const b = createBoard(15);
  // 흑: 가로 막힌 셋 + 세로 막힌 셋 → 4,4로 이기는 수순
  put(b, [[5, 5], [6, 5], [7, 5]], BLACK); play(b, 4, 5, WHITE);
  put(b, [[8, 6], [8, 7], [8, 8]], BLACK); play(b, 8, 9, WHITE);
  const seq = findVCF(b, BLACK, 6);
  assert.ok(seq && seq.length >= 1, 'vcf found');
  assert.deepEqual(seq[0], [8, 5]);
  // 두 단계 VCF: 먼저 4를 만들어 막게 한 뒤 4-4
  const b2 = createBoard(15);
  put(b2, [[3, 10], [4, 10], [5, 10]], BLACK); play(b2, 2, 10, WHITE);
  put(b2, [[7, 6], [7, 7]], BLACK); play(b2, 7, 9, WHITE);
  const s2 = findVCF(b2, BLACK, 6);
  assert.equal(s2, null, 'no vcf here');
});

t('강한 AI는 상대 4를 막고, 자기 5를 완성한다', () => {
  const P = paramsForStage(90);
  const b = createBoard(15);
  put(b, [[3, 3], [4, 3], [5, 3], [6, 3]], WHITE);
  put(b, [[7, 9], [8, 9], [9, 9]], BLACK);
  let m = chooseMove(b, BLACK, P, 7);
  assert.ok((m.x === 2 && m.y === 3) || (m.x === 7 && m.y === 3), 'block four ' + JSON.stringify(m));
  const b2 = createBoard(15);
  put(b2, [[3, 3], [4, 3], [5, 3], [6, 3]], BLACK);
  put(b2, [[7, 9], [8, 9], [9, 9], [10, 9]], WHITE);
  m = chooseMove(b2, BLACK, P, 7);
  assert.ok(m.why === 'win', 'take win');
});

t('1단계부터 기본기: 5목 완성, 4 막기, 연속 열린 3 막기', () => {
  for (const stage of [1, 2, 5, 11]) for (let seed = 1; seed <= 60; seed++) {
    const P = paramsForStage(stage, 'balanced', ((seed * 37) % 100) / 100);
    // 상대(흑) 4 → 막기
    const b = createBoard(15);
    put(b, [[3, 3], [4, 3], [5, 3], [6, 3]], BLACK); put(b, [[3, 4], [4, 5], [9, 9]], WHITE);
    let m = chooseMove(b, WHITE, P, seed);
    assert.ok((m.x === 2 && m.y === 3) || (m.x === 7 && m.y === 3), `stage ${stage} block four ` + JSON.stringify(m));
    // 상대 연속 열린 3 → 양끝 중 하나로 막기
    const b2 = createBoard(15);
    put(b2, [[5, 7], [6, 7], [7, 7]], BLACK); put(b2, [[6, 9], [9, 11]], WHITE);
    m = chooseMove(b2, WHITE, P, seed);
    assert.ok(m.y === 7 && (m.x === 4 || m.x === 8), `stage ${stage} block open three ` + JSON.stringify(m));
    // 내 4 → 5목 완성
    const b3 = createBoard(15);
    put(b3, [[3, 3], [4, 3], [5, 3], [6, 3]], WHITE); put(b3, [[7, 9], [8, 9], [9, 10]], BLACK);
    m = chooseMove(b3, WHITE, P, seed);
    assert.equal(m.why, 'win');
  }
});

t('힌트와 복기', () => {
  const b = createBoard(15);
  put(b, [[3, 3], [4, 3], [5, 3], [6, 3]], WHITE);
  play(b, 7, 7, BLACK);
  const h = hint(b, BLACK);
  assert.ok(h.why.includes('막'), h.why);
  // 힌트는 자리 대신 '잘 봐' 할 돌 줄을 준다(백 4개)
  assert.equal(h.look.tone, 'theirs'); assert.equal(h.look.lines[0].length, 4);
  assert.ok(!h.look.lines[0].some(([x, y]) => (x === 2 || x === 7) && y === 3), '빈 자리는 표시하지 않음');
  // 복기: 흑이 백의 열린 셋을 안 막고 엉뚱한 곳에 둠
  const moves = [[7, 7, 1], [5, 5, 2], [8, 8, 1], [6, 5, 2], [9, 9, 1], [7, 5, 2], [0, 14, 1], [8, 5, 2], [14, 0, 1], [9, 5, 2]];
  const r = review(moves, 15, [], BLACK, createBoard);
  assert.ok(r, 'mistake found');
});

t('단계 위치: 1단계=1, 100단계=30, 단조 증가', () => {
  assert.equal(anchorPos(1), 1); assert.equal(anchorPos(100), 30);
  for (let s = 2; s <= 100; s++) assert.ok(anchorPos(s) >= anchorPos(s - 1));
});

// ---- 단계별 강도 확인: 높은 단계 vs 낮은 단계 자동 대국
function game(stageA, stageB, seed, size = 15) {
  const b = createBoard(size);
  let turn = BLACK, n = 0;
  const ra = rng32(seed * 31 + 5);
  while (n < size * size) {
    const P = paramsForStage(turn === BLACK ? stageA : stageB, 'balanced', ra());
    const m = chooseMove(b, turn, { ...P, nodes: Math.min(P.nodes, 3000), time: 300 }, seed * 131 + n * 7 + 1);
    if (!m) return 0;
    play(b, m.x, m.y, turn);
    if (winLineAt(b, m.x, m.y)) return turn === BLACK ? 1 : -1;
    turn = 3 - turn; n++;
  }
  return 0;
}
function match(hiS, loS, games) {
  let w = 0;
  for (let g = 0; g < games; g++) {
    const r1 = game(hiS, loS, g * 2 + 1); const r2 = game(loS, hiS, g * 2 + 2);
    w += (r1 === 1 ? 1 : r1 === 0 ? 0.5 : 0) + (r2 === -1 ? 1 : r2 === 0 ? 0.5 : 0);
  }
  return w / (games * 2);
}
const ladder = [[25, 1], [50, 20], [75, 45], [100, 70]];
for (const [h, l] of ladder) {
  const t0 = Date.now();
  const r = match(h, l, 10);
  console.log(`  ${h}단계 vs ${l}단계 → 높은 단계 승률 ${(r * 100).toFixed(0)}% (${Date.now() - t0}ms)`);
  assert.ok(r >= 0.6, `ladder ${h} vs ${l}`);
}
console.log(`\n${pass}개 테스트 + 강도 확인 통과`);
