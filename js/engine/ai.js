// 오목 AI: 단계별 정책(못 본 척, 실수, 무작위), 알파베타 탐색, VCF(연속 4) 탐색, 힌트, 복기
import { EMPTY, BLACK, WHITE, ROCK, S, play, undo, shapesAt, scoreShapes, candidates, evaluate, at, fiveCells, openFourCells, rng32, forbiddenShapes, isForbidden, lineStones } from './core.js';
import { makeRule, advance, bansOf } from './rules.js';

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

// bans: 지금 돌이 설 수 없는 칸(보스 규칙). 모양은 빈칸 그대로 보되 고르지 않고, 수읽기에서는 막힌 칸으로 친다
export function chooseMove(b, me, P, seed, bans = []) {
  const no = new Set(bans.map(([x, y]) => x + ',' + y)), free = m => !no.has(m.x + ',' + m.y);
  const walled = fn => {
    const w = bans.filter(([x, y]) => at(b, x, y) === EMPTY);
    for (const [x, y] of w) b.cells[y * b.size + x] = ROCK;
    try { return fn(); } finally { for (const [x, y] of w) b.cells[y * b.size + x] = EMPTY; }
  };
  const rng = rng32(seed);
  const opp = 3 - me;
  const pers = P.personality || {};
  const n = b.size, c = (n / 2) | 0;
  // 첫 수
  const stones = b.moves.length;
  if (stones === 0) {
    if (at(b, c, c) === EMPTY && !no.has(c + ',' + c)) return { x: c, y: c, why: 'open' };
  }
  let list = scoreCandidates(b, me, { atkW: (pers.atk ?? 1) * (P.atkMul ?? 1), defW: (pers.def ?? 1) * (P.beta ?? 0.9), diag: pers.diag ?? 1, radius: P.method === 'near' ? 1 : 2 }).filter(free);
  if (!list.length) return anyCell(b, me, no);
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
  // 3) 내 열린 4 — 상대가 내 열린 3을 안 막았으면 바로 열린 4(기본기, 1단계부터)
  const myO4 = list.filter(m => m.a.open4 || m.a.fours >= 2);
  if (myO4.length && rng() < (P.pOpen4 ?? 1)) {
    const m = myO4.sort((p, q) => q.s - p.s)[0];
    return { x: m.x, y: m.y, why: 'open4' };
  }
  // 4) 상대 열린 3 막기(기본기: 그냥 두면 열린 4가 됨)
  //    상대가 한 수로 4-3·4-4를 만들 자리 미리 막기(내다보기: 단계가 오를수록)
  const isO3 = m => m.d.open4;
  const isFork = m => !m.d.open4 && (m.d.fours >= 2 || (m.d.fours >= 1 && m.d.o3 >= 1));
  const counter = m => P.method === 'search' && m.a.fours >= 1; // 수읽기 단계는 4로 먼저 받아칠 수도 있음
  let blind3 = false;
  const t3 = list.filter(isO3), fk = t3.length ? [] : list.filter(isFork);
  const pBlock3 = P.pBlock3 ?? 1, pFork = P.pFork ?? pBlock3;
  // 뻔히 보이는 연속 3(●●●)은 기본기로 막고, 띈 3(●●_●)은 단계가 오를수록 잘 본다
  const contig = t3.some(m => lineStones(b, m.x, m.y, opp, 3).some(st => st.length === 3 && st.every((p, i) => !i || (Math.abs(p[0] - st[i - 1][0]) <= 1 && Math.abs(p[1] - st[i - 1][1]) <= 1))));
  if (t3.length || fk.length) {
    const sees = rng() < (t3.length ? (contig ? pBlock3 : (P.pBlockSplit ?? pBlock3)) : pFork);
    if (sees) {
      const keep = list.filter(m => (t3.length ? isO3(m) : isFork(m)) || counter(m));
      if (keep.length) list = keep;
    } else {
      blind3 = true;
      list = list.filter(m => !isO3(m) && !isFork(m));
      for (const m of list) m.s = m.a.s * (pers.atk ?? 1) + Math.min(m.d.s, 2500) * 0.3;
    }
  }
  if (!list.length) list = scoreCandidates(b, me).filter(free);
  // 낮은 단계는 내 4-3(양쪽 공격)을 일부러 노리지 않는다(공격은 서툴게, 수비 기본기는 확실하게)
  if (rng() >= (P.pMyFork ?? 1)) for (const m of list) if (m.a.win && !m.a.five) m.s = Math.min(m.a.s, 3000) * (pers.atk ?? 1) * (P.atkMul ?? 1) + m.d.s * (pers.def ?? 1) * (P.beta ?? 0.9);
  // 5) VCF 공격
  if (P.vcf > 0 && !must.length) {
    const seq = walled(() => findVCF(b, me, P.vcf, P.vcf * 4000));
    if (seq && !isForbidden(b, seq[0][0], seq[0][1], me)) return { x: seq[0][0], y: seq[0][1], why: 'vcf' };
  }
  // 6) VCF 방어
  if (P.vcfDef && !must.length) {
    const oseq = walled(() => findVCF(b, opp, P.vcfDef, 30000));
    if (oseq) {
      const cells = new Set(oseq.map(([x, y]) => x + ',' + y));
      const tries = list.filter(m => cells.has(m.x + ',' + m.y) || m.a.fours >= 1).sort((p, q) => q.s - p.s).slice(0, 12);
      for (const m of tries) {
        play(b, m.x, m.y, me);
        const again = walled(() => findVCF(b, opp, P.vcfDef, 15000));
        undo(b);
        if (!again) return { x: m.x, y: m.y, why: 'vcfdef' };
      }
    }
  }
  // 7) 방식별 선택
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
      const r = walled(() => search(b, me, P.depth, P.nodes, P.time ?? 900, P.widths || [14, 10, 8, 7, 6]));
      if (r.move && !isForbidden(b, r.move[0], r.move[1], me)) {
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

// ---- 힌트: "여기 둬"가 아니라 "이걸 잘 봐!" — 중요한 돌들(줄)이나 둘레만 보여 준다.
// x, y(가장 좋은 수)는 복기에서만 쓰고 화면에는 직접 표시하지 않는다.
function anyCell(b, me, no) {
  for (let y = 0; y < b.size; y++) for (let x = 0; x < b.size; x++) if (at(b, x, y) === EMPTY && !no.has(x + ',' + y) && !isForbidden(b, x, y, me)) return { x, y, why: 'any' };
  return null;
}
function lookAt(b, me, x, y, c, min, take, reason) {
  const lines = lineStones(b, x, y, c, min).slice(0, take);
  if (!lines.length) return lookArea(b, x, y, reason);
  return { x, y, reason, look: { lines, tone: c === me ? 'mine' : 'theirs' } };
}
function lookArea(b, x, y, reason) {
  // 정답이 늘 한가운데 오지 않게 5×5 상자를 조금 비켜 놓는다
  const n = b.size, k = b.moves.length;
  const ox = ((k * 7) % 3) - 1, oy = ((k * 5 + 1) % 3) - 1;
  const cx = Math.max(2, Math.min(n - 3, x + ox)), cy = Math.max(2, Math.min(n - 3, y + oy));
  return { x, y, reason, look: { area: [cx - 2, cy - 2, cx + 2, cy + 2] } };
}
export function hint(b, me, bans = []) {
  const w = bans.filter(([x, y]) => at(b, x, y) === EMPTY);
  for (const [x, y] of w) b.cells[y * b.size + x] = ROCK;
  try { return hintOn(b, me); } finally { for (const [x, y] of w) b.cells[y * b.size + x] = EMPTY; }
}
function hintOn(b, me) {
  const opp = 3 - me;
  const list = scoreCandidates(b, me).sort((p, q) => q.s - p.s);
  if (!list.length) return null;
  const five = list.find(m => m.a.five);
  const W = (h, why) => ({ ...h, why }); // why: 복기 화면에서 파란 자리와 함께 보여 줄 설명
  if (five) return W(lookAt(b, me, five.x, five.y, me, 4, 1, '내 돌 4개가 한 줄에 있어! 빛나는 줄을 잘 봐 ✨'), '여기 두면 오목 완성!');
  const block = list.find(m => m.d.five);
  if (block) return W(lookAt(b, me, block.x, block.y, opp, 4, 1, '상대 돌 4개가 한 줄이야! 빨갛게 빛나는 줄을 잘 봐'), '상대가 4개! 여기를 막아야 해');
  const vcf = findVCF(b, me, 8, 20000);
  if (vcf) return W(lookAt(b, me, vcf[0][0], vcf[0][1], me, 3, 2, '내 돌들로 4를 계속 만들 수 있을 것 같아! 빛나는 돌들을 잘 봐'), '4를 계속 만들면 이길 수 있어!');
  const win2 = list.find(m => m.a.win);
  if (win2) return W(lookAt(b, me, win2.x, win2.y, me, 2, 2, '빛나는 내 돌 두 줄을 잘 봐! 한 번에 두 곳을 공격할 수 있어'), '한 번에 두 곳을 공격하는 자리야!');
  const t3 = list.find(m => m.d.open4 || m.d.win);
  if (t3) {
    const r = search(b, me, 3, 6000, 700, [12, 8, 6]);
    const mv = r.move || [t3.x, t3.y];
    const h = lookAt(b, me, t3.x, t3.y, opp, 3, 1, '상대 돌 3개를 잘 봐! 양쪽이 열려 있으면 위험해');
    return { ...h, x: mv[0], y: mv[1], why: '상대의 열린 3을 막자!' };
  }
  const o4 = list.find(m => m.a.open4);
  if (o4) return W(lookAt(b, me, o4.x, o4.y, me, 3, 1, '내 돌 3개를 잘 봐! 양쪽이 다 열려 있어'), '열린 4를 만들 수 있어!');
  const r = search(b, me, 4, 8000, 800, [12, 8, 6, 5]);
  const mv = r.move || [list[0].x, list[0].y];
  const m = list.find(q => q.x === mv[0] && q.y === mv[1]) || list[0];
  const why = m.a.o3 >= 1 ? '열린 3을 만들 수 있어!' : (m.d.o3 >= 1 || m.d.s > m.a.s) ? '상대 줄을 미리 막는 자리야' : '여기가 좋아 보여!';
  return W(lookArea(b, mv[0], mv[1], '노란 네모 안을 잘 봐! 좋은 자리가 숨어 있어'), why);
}

// ---- 복기: 내 수 중에서 '결정적 실수' 찾기
export function review(moves, size, rocks, myColor, makeBoard, startPly = 0, rule = null) {
  const b = makeBoard(size, rocks);
  let rs = rule ? makeRule(rule.kind, b, rule.seed) : null;
  const opp = 3 - myColor;
  for (let i = 0; i < moves.length; i++) {
    const [x, y, c] = moves[i];
    // 먹물에 덮인 때는 아이도 못 봤으니 따지지 않는다
    if (c === myColor && i >= startPly && !(rs?.kind === 'ink' && rs.on)) {
      const bans = bansOf(rs, b);
      // (1) 내가 이길 수 있었는데 놓친 수
      const myWin = fiveCells(b, myColor).filter(([wx, wy]) => !bans.some(([bx, by]) => bx === wx && by === wy));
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
          const h = hint(b, myColor, bans);
          if (h && !(h.x === x && h.y === y)) {
            play(b, h.x, h.y, c);
            const stillLost = fiveCells(b, opp).length > 0 || (!hasFour(b, myColor) && !!findVCF(b, opp, 8, 8000));
            undo(b);
            if (!stillLost) return { ply: i, played: [x, y], best: [h.x, h.y], reason: h.why || h.reason };
          }
        }
      }
    }
    play(b, x, y, c);
    rs = advance(rs, b);
  }
  return null;
}
function hasFour(b, c) { return fiveCells(b, c).length > 0; }

export { WIN };
