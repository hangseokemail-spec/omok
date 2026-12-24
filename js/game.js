// 한 판의 진행: 착수, 기록, 승패, AI 차례, 시간, 무르기, 힌트
import { createBoard, play, undo, winLineAt, fiveCells, openFourCells, moveSummary, emptyCount, boardState, rocksOf, BLACK, WHITE, rng32, isForbidden, forbiddenCells } from './engine/core.js';
import { askAI, resetAI } from './aiclient.js';
import { replayRule, advance, resolve, bansOf, viewOf, slideInto, inInk } from './engine/rules.js';
import { newMagic, stoneWhy, afterStone, anyStone, castWind, castShield, castIce } from './engine/magic.js';

const newTrack = () => ({ myStones: 0, blocks4: 0, blocks3: 0, open4: 0, open3: 0, double: 0, fours: 0, first: null, winDiag: false, winDir: null, best: null });

export class Game {
  constructor(o) {
    Object.assign(this, { mode: 'ai', size: 15, rocks: [], pre: [], speed: 0, undoMax: 0, hintMax: 0, stage: 0, ease: 0, rule: null, magic: false, personality: 'balanced', thinkScale: 1 }, o);
    this.b = createBoard(this.size, this.rocks);
    for (const [x, y, c] of this.pre) play(this.b, x, y, c);
    this.preCount = this.b.moves.length;
    this.turn = BLACK; this.over = false; this.result = null;
    this.track = { 1: newTrack(), 2: newTrack() };
    this.undoUsed = 0; this.hintUsed = 0; this.assisted = false; this.timeouts = { 1: 0, 2: 0 };
    this.listeners = {}; this.busy = false; this.gen = 0; this.started = false; this.hist = [];
    // 보스 규칙 상태(판만 보고 정해져서 무르기·다시 두기에서도 같다)와 마법 오목 상태
    this.ruleState = this.rule ? replayRule(this.rule.kind, this.rule.seed, this.size, this.rocks, this.pre, createBoard, play) : null;
    this.spells = this.magic ? newMagic() : null;
  }
  on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); return this; }
  emit(ev, ...a) { for (const f of this.listeners[ev] || []) f(...a); }
  isHuman(c) { return this.players[c].kind === 'human'; }
  start() { this.started = true; this.emit('update'); this.next(); }
  destroy() { this.over = true; this.gen++; clearInterval(this.timerId); resetAI(); }

  next() {
    if (this.over) return;
    const p = this.players[this.turn];
    this.startTimer();
    if (p.kind === 'ai') this.aiTurn();
  }
  canHumanMove() { return this.started && !this.over && !this.busy && this.isHuman(this.turn); }

  humanCell(x, y) {
    if (!this.canHumanMove()) return false;
    return this.place(x, y, this.turn);
  }
  // 여기를 누르면 돌이 어디에 서는가(못 두면 까닭)
  legal(x, y, c) {
    const q = resolve(this.ruleState, this.b, x, y);
    if (!q.ok) return q;
    if (this.spells) { const why = stoneWhy(this.spells, this.b, c, x, y); if (why) return { ok: false, why, x, y }; }
    // 일반룰: 쌍삼(3-3)은 둘 수 없다
    if (isForbidden(this.b, q.x, q.y, c)) return { ok: false, why: 'ban', x, y };
    return q;
  }
  snap() { return { moves: this.b.moves.map(m => m.slice()), turn: this.turn, track: JSON.stringify(this.track), ruleState: this.ruleState, spells: this.spells }; }
  // 수를 두고 기록. (tx,ty)는 누른 칸, (x,y)는 돌이 선 칸(젤리에서는 다를 수 있다)
  place(tx, ty, c, opts = {}) {
    const b = this.b;
    if (this.over || c !== this.turn) return false;
    const q = opts.remote ? { ok: b.cells[ty * b.size + tx] === 0, why: 'full', x: tx, y: ty } : this.legal(tx, ty, c); // 상대 기기에서 온 수는 그쪽에서 이미 확인함
    if (!q.ok) { if (q.why !== 'full') this.emit('forbidden', { x: tx, y: ty, c, why: q.why }); return false; }
    const { x, y } = q;
    this.hist.push(this.snap());
    const opp = 3 - c;
    const oppFive = fiveCells(b, opp), oppOpen = openFourCells(b, opp);
    play(b, x, y, c);
    const T = this.track[c];
    T.myStones++;
    if (!T.first) T.first = [x, y];
    if (oppFive.some(([a, d]) => a === x && d === y)) T.blocks4++;
    else if (oppOpen.some(([a, d]) => a === x && d === y)) T.blocks3++;
    const sm = moveSummary(b, x, y, c);
    if (sm.open4) T.open4++;
    T.open3 += sm.o3;
    if (sm.fours >= 1) T.fours++;
    if (sm.double) T.double++;
    const blocked4 = oppFive.some(([a, d]) => a === x && d === y);
    // 져도 보여 줄 '멋진 한 수': 가장 값진 수 하나를 기억한다
    const worth = sm.double ? [5, 'double'] : sm.open4 ? [4, 'open4'] : blocked4 ? [3, 'block4'] : sm.o3 ? [2, 'open3'] : oppOpen.some(([a, d]) => a === x && d === y) ? [1, 'block3'] : null;
    if (worth && (!T.best || worth[0] >= T.best.w)) T.best = { w: worth[0], kind: worth[1], ply: b.moves.length, x, y };
    this.stopTimer();
    this.ruleState = advance(this.ruleState, b);
    if (this.spells) this.spells = afterStone(this.spells);
    this.emit('move', { x, y, c, summary: sm, blocked4, remote: opts.remote, from: q.slid ? [tx, ty] : null });
    const w = winLineAt(b, x, y);
    if (w) {
      T.winDir = w.dir; T.winDiag = w.dir[0] !== 0 && w.dir[1] !== 0;
      return this.finish({ winner: c, line: w.line, reason: 'five' }), true;
    }
    if (emptyCount(b) === 0) return this.finish({ winner: 0, reason: 'full' }), true;
    this.turn = opp;
    if (this.spells && !anyStone(this.spells, b, opp)) return this.finish({ winner: 0, reason: 'full' }), true;
    this.emit('update');
    this.next();
    return true;
  }
  // 마법 오목: 바람(from,to)·방패(at)·얼음(at). 돌아오는 값이 null이면 성공, 아니면 못 쓴 까닭
  cast(kind, from, to) {
    if (!this.spells || !this.canHumanMove()) return 'turn';
    const before = this.snap(), c = this.turn;
    const q = kind === 'wind' ? castWind(this.spells, this.b, c, from, to) : kind === 'shield' ? castShield(this.spells, this.b, c, from) : castIce(this.spells, this.b, c, from);
    if (!q.ok) return q.why;
    this.hist.push(before); this.spells = q.m;
    this.emit('spell', { kind, c, from, to }); this.emit('update');
    return null;
  }
  // 지금 돌이 설 수 없는 칸(보스 규칙과 얼음)
  blockedCells() { return [...bansOf(this.ruleState, this.b), ...(this.spells ? this.spells.ice.map(i => [i.x, i.y]) : [])]; }
  // 정해 준 자리에 못 두면 둘 수 있는 가까운 칸을 찾는다(AI가 먹물 밑의 돌을 못 본 때)
  placeNear(mv, c, opts) {
    const q = mv && this.legal(mv.x, mv.y, c);
    if (q?.ok) return this.place(mv.x, mv.y, c, opts);
    const n = this.size, ox = mv?.x ?? n >> 1, oy = mv?.y ?? n >> 1, list = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (this.legal(x, y, c).ok) list.push([Math.max(Math.abs(x - ox), Math.abs(y - oy)), x, y]);
    if (!list.length) { this.finish({ winner: 0, reason: 'full' }); return false; }
    list.sort((p, q) => p[0] - q[0]);
    return this.place(list[0][1], list[0][2], c, opts);
  }
  finish(r) {
    if (this.over) return;
    this.over = true; this.result = r; this.stopTimer(); this.gen++;
    this.emit('update'); this.emit('end', r);
  }
  resign(c) { if (!this.over) this.finish({ winner: 3 - c, reason: 'resign', loser: c }); }

  async aiTurn() {
    const gen = this.gen, c = this.turn;
    this.busy = true; this.emit('thinking', true);
    const t0 = performance.now();
    let mv;
    try {
      mv = await askAI({ type: 'move', state: viewOf(this.ruleState, boardState(this.b, this.rocks)), bans: this.blockedCells(), me: c, stage: this.stage, ease: this.ease, rule: this.rule?.kind, personality: this.personality, seed: (Math.random() * 1e9) | 0 });
    } catch (e) { if (gen !== this.gen) return; console.warn(e); }
    if (gen !== this.gen || this.over) return;
    if (mv && !this.legal(mv.x, mv.y, c).ok) { // 먹물에 가린 돌 때문에 못 두는 칸을 골랐으면 판을 다 보고 다시 고른다
      try { mv = await askAI({ type: 'move', state: boardState(this.b, this.rocks), bans: this.blockedCells(), me: c, stage: this.stage, ease: this.ease, rule: this.rule?.kind, personality: this.personality, seed: (Math.random() * 1e9) | 0 }); } catch (e) { if (gen !== this.gen) return; }
      if (gen !== this.gen || this.over) return;
    }
    const spent = performance.now() - t0;
    const st = this.stage || 50;
    let lo = 800, hi = 1600;
    if (st > 30) { lo = 1000; hi = 2000; }
    if (st > 70) { lo = 600; hi = 2500; }
    if (mv && (mv.why === 'block4' || mv.why === 'win')) { lo = 500; hi = 800; }
    if (this.b.moves.length <= 1) { lo = 400; hi = 700; }
    const want = (lo + Math.random() * (hi - lo)) * this.thinkScale;
    if (spent < want) await new Promise(r => setTimeout(r, want - spent));
    if (gen !== this.gen || this.over) return;
    this.busy = false; this.emit('thinking', false);
    if (!mv) { this.finish({ winner: 0, reason: 'full' }); return; }
    if (mv.why === 'win') { await new Promise(r => setTimeout(r, 250)); if (gen !== this.gen || this.over) return; }
    // 젤리로 미끄러져 들어갈 수 있으면 가끔 그 길로 둔다(규칙을 눈으로 보여 준다)
    const via = Math.random() < 0.6 ? slideInto(this.ruleState, this.b, mv.x, mv.y) : null;
    if (via && this.legal(via[0], via[1], c).ok) this.place(via[0], via[1], c);
    else this.placeNear(mv, c);
  }

  // 무르기: AI전은 내 수 + AI 수를 함께
  canUndo() {
    if (this.over || this.busy || this.mode === 'online') return false;
    if (this.hist.length < (this.mode === 'ai' ? 2 : 1)) return false;
    return this.undoMax < 0 || this.undoUsed < this.undoMax;
  }
  undo() {
    if (!this.canUndo()) return false;
    this.gen++; resetAI();
    let h; for (let i = this.mode === 'ai' ? 2 : 1; i > 0; i--) h = this.hist.pop();
    // 판과 함께 막기·열린 3 같은 기록, 보스 규칙, 마법도 그때로 되돌린다
    while (undo(this.b));
    for (const m of h.moves) play(this.b, ...m);
    this.turn = h.turn; this.track = JSON.parse(h.track); this.ruleState = h.ruleState; this.spells = h.spells;
    this.undoUsed++; this.assisted = true; this.busy = false;
    this.emit('thinking', false); this.emit('update');
    this.next();
    return true;
  }
  humanColor() { return this.isHuman(BLACK) ? BLACK : WHITE; }
  canHint() { return this.started && !this.over && !this.busy && this.isHuman(this.turn) && this.mode !== 'online' && (this.hintMax < 0 || this.hintUsed < this.hintMax); }
  async hint() {
    if (!this.canHint()) return null;
    const was = this.assisted, gen = this.gen, ply = this.b.moves.length;
    this.hintUsed++; this.assisted = true; this.emit('update');
    let h = null;
    try { h = await askAI({ type: 'hint', state: viewOf(this.ruleState, boardState(this.b, this.rocks)), bans: this.blockedCells(), me: this.turn }); } catch (e) { h = null; }
    if (this.over) return null;
    // 계산하는 사이 돌을 두거나 물렀으면 옛 힌트는 버리고 횟수도 돌려준다
    if (gen !== this.gen || ply !== this.b.moves.length || !h) { this.hintUsed--; this.assisted = was || this.undoUsed > 0; this.emit('update'); return null; }
    return h;
  }
  // 위험 표시: 상대가 다음에 5목을 만들 수 있는 칸(빨강), 열린 4가 되는 칸(주황)
  dangers(forColor) {
    const opp = 3 - forColor, no = new Set(this.blockedCells().map(p => p.join(','))), free = ([x, y]) => !no.has(x + ',' + y);
    return { danger: fiveCells(this.b, opp).filter(free), warn: openFourCells(this.b, opp).filter(free) };
  }
  bans() { return this.isHuman(this.turn) && !this.over ? forbiddenCells(this.b, this.turn).filter(([x, y]) => !inInk(this.ruleState, x, y)) : [];
  }
  // 시간 제한
  startTimer() {
    clearInterval(this.timerId);
    const limit = this.perMove();
    if (!limit) { this.timeLeft = 0; return; }
    this.timeLeft = limit + (this.timeouts[this.turn] === 1 ? 0 : 0);
    const c = this.turn, gen = this.gen;
    this.timerId = setInterval(() => {
      if (gen !== this.gen || this.over) { clearInterval(this.timerId); return; }
      this.timeLeft -= 1;
      this.emit('timer', this.timeLeft, c);
      if (this.timeLeft <= 0) { clearInterval(this.timerId); this.emit('timeout', c); }
    }, 1000);
    this.emit('timer', this.timeLeft, c);
  }
  stopTimer() { clearInterval(this.timerId); }
  perMove() {
    const p = this.players[this.turn];
    if (this.mode === 'ai') return p.kind === 'human' ? this.speed : 0;
    return this.speed || 0;
  }
  // 시간이 다 되면 약한 AI가 대신 한 수
  async autoMove(c) {
    if (this.over || this.turn !== c) return;
    const gen = this.gen;
    const mv = await askAI({ type: 'move', state: boardState(this.b, this.rocks), bans: this.blockedCells(), me: c, anchor: 8, seed: (Math.random() * 1e9) | 0 });
    if (gen !== this.gen || this.over || this.turn !== c) return;
    this.placeNear(mv, c, { auto: true });
  }
  stats(c) {
    const T = this.track[c], o = this.track[3 - c];
    return { ...T, oppFours: o.fours, totalMoves: this.b.moves.length - this.preCount, centerFirst: !!(T.first && T.first[0] === (this.size >> 1) && T.first[1] === (this.size >> 1)) };
  }
}
