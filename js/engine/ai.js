// 오목 AI: 단계별 정책(못 본 척, 실수, 무작위), 알파베타 탐색, VCF(연속 4) 탐색, 힌트, 복기
import { EMPTY, BLACK, WHITE, S, play, undo, shapesAt, scoreShapes, candidates, evaluate, at, fiveCells, openFourCells, rng32, forbiddenShapes, isForbidden } from './core.js';

const WIN = 1e8;
const NO_THREAT = { s: 0, fours: 0, o3: 0, five: false, open4: false, win: false };

// 후보 칸마다 공격/수비 모양 점수
export function scoreCandidates(b, me, opts = {}) {
  const opp = 3 - me, out = [];
  const sa = [0, 0, 0, 0], sd = [0, 0, 0, 0];
  const atkW = opts.atkW ?? 1, defW = opts.defW ?? 0.9, diag = opts.diag ?? 1;
  for (const [x, y] of candidates(b, opts.radius ?? 2)) {
    shapesAt(b, x, y, me, sa);
    if (forbiddenShapes(sa)) continue; // 쌍삼 자리는 둘 수 없음
    shapesAt(b, x, y, opp, sd);
    const A = scoreShapes(sa, diag), D = forbiddenShapes(sd) ? NO_THREAT : scoreShapes(sd); // 상대도 못 두는 자리는 위협이 아님
    out.push({ x, y, a: A, d: D, s: A.s * atkW + D.s * defW });
  }
  return out;
}

// ---- 알파베타 탐색
function orderedMoves(b, me, limit) {
  const list = scoreCandidates(b, me);
  const myFive = list.filter(m => m.a.five);
  if (myFive.length) return { win: myFive[0], list: [] };
  const oppFive = list.filter(m => m.d.five);
  if (oppFive.length >= 2) return { lose: true, list: [oppFive[0]] };
  if (oppFive.length === 1) return { list: [oppFive[0]] };
  const oppOpen4 = list.filter(m => m.d.open4 || m.d.fours >= 2 || (m.d.fours >= 1 && m.d.o3 >= 1));
  let pool = list;
  if (oppOpen4.length) {
    // 상대의 열린 3·필승 준비 → 막는 수나 내 4 만들기만
    pool = list.filter(m => m.d.s >= 3000 || m.a.fours >= 1);
  }
  pool.sort((p, q) => q.s - p.s);
  return { list: pool.slice(0, limit) };
}

export function search(b, me, depth, nodeLimit, timeLimit, widths) {
  const ctx = { nodes: 0, nodeLimit, stop: false, t0: Date.now(), timeLimit, tt: new Map() };
  let bestMove = null, bestScore = -Infinity;
  for (let d = 1; d <= depth; d++) {
    const r = negamaxRoot(b, me, d, ctx, widths, bestMove);
    if (ctx.stop && d > 1) break;
    if (r.move) { bestMove = r.move; bestScore = r.score; }
    if (bestScore > WIN / 2) break;
  }
  return { move: bestMove, score: bestScore, nodes: ctx.nodes };
}

function negamaxRoot(b, me, depth, ctx, widths, pv) {
  const om = orderedMoves(b, me, widths[0]);
  if (om.win) return { move: [om.win.x, om.win.y], score: WIN };
  let list = om.list;
  if (pv) { const i = list.findIndex(m => m.x === pv[0] && m.y === pv[1]); if (i > 0) list = [list[i], ...list.slice(0, i), ...list.slice(i + 1)]; }
  let alpha = -Infinity, best = null;
  for (const m of list) {
    play(b, m.x, m.y, me);
    const v = -negamax(b, 3 - me, depth - 1, -Infinity, -alpha, 1, ctx, widths);
    undo(b);
    if (ctx.stop && best) break;
    if (v > alpha || !best) { alpha = v; best = [m.x, m.y]; }
  }
  return { move: best, score: alpha };
}

function negamax(b, me, depth, alpha, beta, ply, ctx, widths) {
  if (++ctx.nodes > ctx.nodeLimit || ((ctx.nodes & 255) === 0 && Date.now() - ctx.t0 > ctx.timeLimit)) { ctx.stop = true; return 0; }
  if (ctx.stop) return 0;
  const key = b.hash1 + ':' + b.hash2 + ':' + me;
  const hit = ctx.tt.get(key);
  if (hit && hit.depth >= depth) return hit.v;
  const om = orderedMoves(b, me, widths[Math.min(ply, widths.length - 1)]);
  if (om.win) return WIN - ply;
  if (om.lose) return -(WIN - ply - 1);
  if (depth <= 0) return evaluate(b, me);
  if (!om.list.length) return 0;
  let best = -Infinity;
  for (const m of om.list) {
    play(b, m.x, m.y, me);
    // 강제수(막기)는 깊이를 줄이지 않는다
    const forced = om.list.length === 1 ? 1 : 0;
    const v = -negamax(b, 3 - me, depth - 1 + (forced && ply < 10 ? 1 : 0), -beta, -alpha, ply + 1, ctx, widths);
    undo(b);
    if (ctx.stop) return 0;
    if (v > best) best = v;
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  ctx.tt.set(key, { depth, v: best });
  return best;
}

// ---- VCF: 계속 4를 만들어 이기는 수순 찾기
export function findVCF(b, me, maxMoves, nodeLimit = 20000) {
  const ctx = { nodes: 0, nodeLimit, fail: new Set() };
  return vcf(b, me, maxMoves, ctx);
}
function vcf(b, me, left, ctx) {
  if (++ctx.nodes > ctx.nodeLimit) return null;
  const opp = 3 - me, sh = [0, 0, 0, 0];
  const myFive = fiveCells(b, me);
  if (myFive.length) return [myFive[0]];
  if (left <= 0) return null;
  const key = b.hash1 + ':' + b.hash2;
  if (ctx.fail.has(key)) return null;
  const oppFive = fiveCells(b, opp);
  const moves = [];
  for (const [x, y] of candidates(b, 1)) {
    shapesAt(b, x, y, me, sh);
    if (forbiddenShapes(sh)) continue;
    const r = scoreShapes(sh);
    if (r.fours >= 1) moves.push({ x, y, r });
  }
  // 상대가 4를 가지고 있으면 그 자리를 막으면서 4를 만드는 수만
  const legal = oppFive.length ? moves.filter(m => oppFive.some(([fx, fy]) => fx === m.x && fy === m.y)) : moves;
  if (oppFive.length >= 2) { ctx.fail.add(key); return null; }
  legal.sort((p, q) => (q.r.open4 || q.r.fours >= 2 ? 1 : 0) - (p.r.open4 || p.r.fours >= 2 ? 1 : 0) || q.r.o3 - p.r.o3);
  for (const m of legal) {
    play(b, m.x, m.y, me);
    if (m.r.open4 || m.r.fours >= 2) { undo(b); return [[m.x, m.y]]; }
    const blocks = fiveCells(b, me);
    if (blocks.length !== 1) { undo(b); if (blocks.length >= 2) return [[m.x, m.y]]; continue; }
    const [dx, dy] = blocks[0];
    // 막는 자리가 상대에게 쌍삼 금수면 상대는 막을 수 없다
    if (isForbidden(b, dx, dy, opp)) { undo(b); return [[m.x, m.y]]; }
    play(b, dx, dy, opp);
    // 막은 돌로 상대가 5목이 되면 실패
    const r = at(b, dx, dy) === opp && isFiveNow(b, dx, dy, opp) ? null : vcf(b, me, left - 1, ctx);
    undo(b); undo(b);
    if (r) return [[m.x, m.y], [dx, dy], ...r];
  }
  ctx.fail.add(key);
  return null;
}
function isFiveNow(b, x, y, c) {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    let n = 1;
    for (let k = 1; at(b, x + dx * k, y + dy * k) === c; k++) n++;
    for (let k = 1; at(b, x - dx * k, y - dy * k) === c; k++) n++;
    if (n === 5) return true;
  }
  return false;
}

// ---- 단계별 착수 정책
function softmaxPick(list, tau, rng) {
  if (!list.length) return null;
  const u = list.map(m => Math.log10(1 + Math.max(0, m.s)));
  const top = Math.max(...u);
  if (tau <= 0.01) return list[u.indexOf(top)];
  const w = u.map(v => Math.exp((v - top) / tau));
  let r = rng() * w.reduce((a, c) => a + c, 0);
  for (let i = 0; i < list.length; i++) { r -= w[i]; if (r <= 0) return list[i]; }
  return list[list.length - 1];
}

export function chooseMove(b, me, P, seed) {
  const rng = rng32(seed);
  const opp = 3 - me;
  const pers = P.personality || {};
  const n = b.size, c = (n / 2) | 0;
  // 첫 수
  const stones = b.moves.length;
  if (stones === 0) {
    if (at(b, c, c) === EMPTY) return { x: c, y: c, why: 'open' };
  }
  let list = scoreCandidates(b, me, { atkW: pers.atk ?? 1, defW: (pers.def ?? 1) * (P.beta ?? 0.9), diag: pers.diag ?? 1, radius: P.method === 'near' ? 1 : 2 });
  if (!list.length) return null;
  // 두 번째 수(백 첫 수)는 흑돌 옆에 다양하게
  if (stones === 1 && P.method !== 'near') {
    const adj = list.filter(m => Math.abs(m.x - b.moves[0][0]) <= 1 && Math.abs(m.y - b.moves[0][1]) <= 1);
    if (adj.length) { const m = adj[(rng() * adj.length) | 0]; return { x: m.x, y: m.y, why: 'open' }; }
  }
  // 1) 내 5목 완성
  const win = list.filter(m => m.a.five);
  if (win.length) {
    if (rng() < P.pFinish) return { x: win[0].x, y: win[0].y, why: 'win' };
    list = list.filter(m => !m.a.five);
  }
  // 2) 상대 4 막기
  const must = list.filter(m => m.d.five);
  if (must.length) {
    if (rng() < P.pBlock4) return { x: must[0].x, y: must[0].y, why: 'block4' };
    list = list.filter(m => !m.d.five);
  }
  // 3) 상대 열린 3 (막지 않으면 열린 4)
  const threat3 = list.filter(m => m.d.open4 || m.d.fours >= 2 || (m.d.fours >= 1 && m.d.o3 >= 1));
  let blind3 = false;
  if (threat3.length && rng() >= P.pBlock3) {
    blind3 = true;
    list = list.filter(m => !(m.d.open4 || m.d.fours >= 2 || (m.d.fours >= 1 && m.d.o3 >= 1)));
    for (const m of list) m.s = m.a.s * (pers.atk ?? 1) + Math.min(m.d.s, 2500) * 0.3;
  }
  if (!list.length) list = scoreCandidates(b, me);
  // 4) VCF 공격
  if (P.vcf > 0 && !must.length) {
    const seq = findVCF(b, me, P.vcf, P.vcf * 4000);
    if (seq) return { x: seq[0][0], y: seq[0][1], why: 'vcf' };
  }
  // 5) VCF 방어
  if (P.vcfDef && !must.length) {
    const oseq = findVCF(b, opp, P.vcfDef, 30000);
    if (oseq) {
      const cells = new Set(oseq.map(([x, y]) => x + ',' + y));
      const tries = list.filter(m => cells.has(m.x + ',' + m.y) || m.a.fours >= 1).sort((p, q) => q.s - p.s).slice(0, 12);
      for (const m of tries) {
        play(b, m.x, m.y, me);
        const again = findVCF(b, opp, P.vcfDef, 15000);
        undo(b);
        if (!again) return { x: m.x, y: m.y, why: 'vcfdef' };
      }
    }
  }
  // 6) 방식별 선택
  let pick;
  if (P.method === 'near') {
    const pool = list.filter(m => m.a.s + m.d.s > 0);
    const arr = pool.length ? pool : list;
    pick = arr[(rng() * arr.length) | 0];
  } else if (P.method === 'weighted') {
    for (const m of list) m.s = m.a.s + m.d.s * (P.beta ?? 0.3);
    pick = softmaxPick(list, P.tau, rng);
  } else {
    list.sort((p, q) => q.s - p.s);
    if (P.method === 'search' && P.depth >= 2 && !blind3) {
      const r = search(b, me, P.depth, P.nodes, P.time ?? 900, P.widths || [14, 10, 8, 7, 6]);
      if (r.move) {
        const best = list.find(m => m.x === r.move[0] && m.y === r.move[1]) || { x: r.move[0], y: r.move[1], s: 1e9 };
        // 상위 후보에 탐색 결과를 맨 앞으로
        list = [best, ...list.filter(m => m !== best)];
        list[0].s = Math.max(list[0].s, (list[1]?.s || 0) * 3 + 1);
      }
    }
    // 실수: 상위 K개 중 무작위
    if (P.mistake && rng() < P.mistake) {
      let pool = list.slice(0, P.mistakeK ?? 7);
      if (P.safeMistake) {
        pool = pool.filter(m => {
          play(b, m.x, m.y, me);
          const bad = fiveCells(b, opp).length > 0 || openFourCells(b, opp).length > 0;
          undo(b); return !bad;
        });
        if (!pool.length) pool = list.slice(0, 2);
      }
      pick = pool[(rng() * pool.length) | 0];
    } else if (P.method === 'search' && P.depth >= 2 && !blind3) {
      pick = list[0];
    } else {
      pick = softmaxPick(list.slice(0, 12), P.tau, rng);
    }
  }
  return { x: pick.x, y: pick.y, why: 'play' };
}

// ---- 힌트: 강한 설정으로 한 수 + 이유
export function hint(b, me) {
  const list = scoreCandidates(b, me).sort((p, q) => q.s - p.s);
  if (!list.length) return null;
  const five = list.find(m => m.a.five);
  if (five) return { x: five.x, y: five.y, reason: '여기 두면 오목 완성!' };
  const block = list.find(m => m.d.five);
  if (block) return { x: block.x, y: block.y, reason: '상대가 4개! 여기를 막아야 해' };
  const vcf = findVCF(b, me, 8, 20000);
  if (vcf) return { x: vcf[0][0], y: vcf[0][1], reason: '4를 계속 만들면 이길 수 있어!' };
  const win2 = list.find(m => m.a.win);
  if (win2) return { x: win2.x, y: win2.y, reason: '한 번에 두 곳을 공격하는 자리야!' };
  const t3 = list.find(m => m.d.open4 || m.d.win);
  if (t3) {
    const r = search(b, me, 3, 6000, 700, [12, 8, 6]);
    const mv = r.move || [t3.x, t3.y];
    return { x: mv[0], y: mv[1], reason: '상대의 열린 3을 막자!' };
  }
  const o4 = list.find(m => m.a.open4);
  if (o4) return { x: o4.x, y: o4.y, reason: '열린 4를 만들 수 있어!' };
  const r = search(b, me, 4, 8000, 800, [12, 8, 6, 5]);
  const mv = r.move || [list[0].x, list[0].y];
  const m = list.find(q => q.x === mv[0] && q.y === mv[1]) || list[0];
  let reason = '여기가 좋아 보여!';
  if (m.a.o3 >= 1) reason = '열린 3을 만들 수 있어!';
  else if (m.d.o3 >= 1 || m.d.s > m.a.s) reason = '상대 줄을 미리 막는 자리야';
  return { x: mv[0], y: mv[1], reason };
}

// ---- 복기: 내 수 중에서 '결정적 실수' 찾기
export function review(moves, size, rocks, myColor, makeBoard, startPly = 0) {
  const b = makeBoard(size, rocks);
  const opp = 3 - myColor;
  for (let i = 0; i < moves.length; i++) {
    const [x, y, c] = moves[i];
    if (c === myColor && i >= startPly) {
      // (1) 내가 이길 수 있었는데 놓친 수
      const myWin = fiveCells(b, myColor);
      if (myWin.length && !myWin.some(([wx, wy]) => wx === x && wy === y)) {
        return { ply: i, played: [x, y], best: myWin[0], reason: '여기 두면 오목 완성이었어!' };
      }
      // (2) 이 수를 둔 뒤 상대에게 필승 수순이 처음 생긴 경우
      const beforeLost = fiveCells(b, opp).length >= 2;
      if (!beforeLost) {
        play(b, x, y, c);
        const oppWinNow = fiveCells(b, opp).length > 0 || (!hasFour(b, myColor) && !!findVCF(b, opp, 8, 8000));
        undo(b);
        if (oppWinNow) {
          const h = hint(b, myColor);
          if (h && !(h.x === x && h.y === y)) {
            play(b, h.x, h.y, c);
            const stillLost = fiveCells(b, opp).length > 0 || (!hasFour(b, myColor) && !!findVCF(b, opp, 8, 8000));
            undo(b);
            if (!stillLost) return { ply: i, played: [x, y], best: [h.x, h.y], reason: h.reason };
          }
        }
      }
    }
    play(b, x, y, c);
  }
  return null;
}
function hasFour(b, c) { return fiveCells(b, c).length > 0; }

export { WIN };
