// 한 판의 진행: 착수, 기록, 승패, AI 차례, 시간, 무르기, 힌트
import { createBoard, play, undo, winLineAt, fiveCells, openFourCells, moveSummary, emptyCount, boardState, rocksOf, BLACK, WHITE, rng32, isForbidden, forbiddenCells } from './engine/core.js';
import { askAI, resetAI } from './aiclient.js';

const newTrack = () => ({ myStones: 0, blocks4: 0, blocks3: 0, open4: 0, open3: 0, double: 0, fours: 0, first: null, winDiag: false, winDir: null });

export class Game {
  constructor(o) {
    Object.assign(this, { mode: 'ai', size: 15, rocks: [], pre: [], speed: 0, undoMax: 0, hintMax: 0, stage: 0, personality: 'balanced', thinkScale: 1 }, o);
    this.b = createBoard(this.size, this.rocks);
    for (const [x, y, c] of this.pre) play(this.b, x, y, c);
    this.preCount = this.b.moves.length;
    this.turn = BLACK; this.over = false; this.result = null;
    this.track = { 1: newTrack(), 2: newTrack() };
    this.undoUsed = 0; this.hintUsed = 0; this.assisted = false; this.timeouts = { 1: 0, 2: 0 };
    this.listeners = {}; this.busy = false; this.gen = 0;
  }
  on(ev, fn) { (this.listeners[ev] = this.listeners[ev] || []).push(fn); return this; }
  emit(ev, ...a) { for (const f of this.listeners[ev] || []) f(...a); }
  isHuman(c) { return this.players[c].kind === 'human'; }
  start() { this.emit('update'); this.next(); }
  destroy() { this.over = true; this.gen++; clearInterval(this.timerId); resetAI(); }

  next() {
    if (this.over) return;
    const p = this.players[this.turn];
    this.startTimer();
    if (p.kind === 'ai') this.aiTurn();
  }
  canHumanMove() { return !this.over && !this.busy && this.isHuman(this.turn); }

  humanCell(x, y) {
    if (!this.canHumanMove()) return false;
    return this.place(x, y, this.turn);
  }
  // 수를 두고 기록
  place(x, y, c, opts = {}) {
    const b = this.b;
    if (this.over || c !== this.turn || b.cells[y * b.size + x] !== 0) return false;
    // 일반룰: 쌍삼(3-3)은 둘 수 없다 (상대 기기에서 온 수는 그쪽에서 이미 확인함)
    if (!opts.remote && isForbidden(b, x, y, c)) { this.emit('forbidden', { x, y, c }); return false; }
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
    this.stopTimer();
    this.emit('move', { x, y, c, summary: sm, blocked4: oppFive.some(([a, d]) => a === x && d === y), remote: opts.remote });
    const w = winLineAt(b, x, y);
    if (w) {
      T.winDir = w.dir; T.winDiag = w.dir[0] !== 0 && w.dir[1] !== 0;
      return this.finish({ winner: c, line: w.line, reason: 'five' }), true;
    }
    if (emptyCount(b) === 0) return this.finish({ winner: 0, reason: 'full' }), true;
    this.turn = opp;
    this.emit('update');
    this.next();
    return true;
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
      mv = await askAI({ type: 'move', state: boardState(this.b, this.rocks), me: c, stage: this.stage, anchor: this.anchor, personality: this.personality, seed: (Math.random() * 1e9) | 0 });
    } catch (e) { if (gen !== this.gen) return; console.warn(e); }
    if (gen !== this.gen || this.over) return;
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
    if (mv.why === 'win') await new Promise(r => setTimeout(r, 250));
    this.place(mv.x, mv.y, c);
  }

  // 무르기: AI전은 내 수 + AI 수를 함께
  canUndo() {
    if (this.over || this.busy || this.mode === 'online') return false;
    if (this.b.moves.length - this.preCount < (this.mode === 'ai' ? 2 : 1)) return false;
    return this.undoMax < 0 || this.undoUsed < this.undoMax;
  }
  undo() {
    if (!this.canUndo()) return false;
    this.gen++; resetAI();
    const n = this.mode === 'ai' ? (this.isHuman(this.turn) ? 2 : 1) : 1;
    for (let i = 0; i < n; i++) { const m = undo(this.b); if (m) this.track[m[2]].myStones--; }
    this.turn = this.mode === 'ai' ? this.humanColor() : 3 - this.turn;
    this.undoUsed++; this.assisted = true; this.busy = false;
    this.emit('thinking', false); this.emit('update');
    this.next();
    return true;
  }
  humanColor() { return this.isHuman(BLACK) ? BLACK : WHITE; }
  canHint() { return !this.over && !this.busy && this.isHuman(this.turn) && this.mode !== 'online' && (this.hintMax < 0 || this.hintUsed < this.hintMax); }
  async hint() {
    if (!this.canHint()) return null;
    this.hintUsed++; this.assisted = true; this.emit('update');
    const gen = this.gen;
    const h = await askAI({ type: 'hint', state: boardState(this.b, this.rocks), me: this.turn });
    if (gen !== this.gen) return null;
    return h;
  }
  // 위험 표시: 상대가 다음에 5목을 만들 수 있는 칸(빨강), 열린 4가 되는 칸(주황)
  dangers(forColor) {
    const opp = 3 - forColor;
    return { danger: fiveCells(this.b, opp), warn: openFourCells(this.b, opp) };
  }
  bans() { return this.isHuman(this.turn) && !this.over ? forbiddenCells(this.b, this.turn) : [];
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
    const mv = await askAI({ type: 'move', state: boardState(this.b, this.rocks), me: c, anchor: 8, seed: (Math.random() * 1e9) | 0 });
    if (gen !== this.gen || this.over || this.turn !== c) return;
    if (mv) this.place(mv.x, mv.y, c, { auto: true });
  }
  stats(c) {
    const T = this.track[c], o = this.track[3 - c];
    return { ...T, oppFours: o.fours, totalMoves: this.b.moves.length - this.preCount, centerFirst: !!(T.first && T.first[0] === (this.size >> 1) && T.first[1] === (this.size >> 1)) };
  }
}
