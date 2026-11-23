// 난이도 보정: '아이 흉내 봇'이 각 단계 AI와 자동으로 두어 승률을 잰다. (아이가 흑, 1~10단계는 11줄 판)
// node tools/calibrate.mjs [판 수] [단계들] [봇들]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { cpus } from 'node:os';
import { createBoard, play, winLineAt, emptyCount, isForbidden, rng32 } from '../js/engine/core.js';
import { chooseMove } from '../js/engine/ai.js';
import { paramsForStage, paramsAt, PERSONALITIES } from '../js/engine/levels.js';

const base = { personality: PERSONALITIES.balanced, nodes: 0, vcf: 0, vcfDef: 0, depth: 1, mistakeK: 8, pFinish: 1 };
export const KIDS = {
  K1: { ...base, name: '처음 배우는 아이', method: 'eval1', mistake: 0.35, pBlock4: 0.75, pBlock3: 0.15, pFinish: 0.9, tau: 1.4, beta: 0.6 },
  K2: { ...base, name: '조금 하는 아이', method: 'eval1', mistake: 0.15, pBlock4: 0.97, pBlock3: 0.55, tau: 0.8, beta: 0.85 },
  KR: { ...base, name: '규칙을 아는 아이', method: 'eval1', mistake: 0.2, pBlock4: 0.98, pBlock3: 0.9, pFork: 0.2, tau: 0.9, beta: 0.85 },
  K3: { ...base, name: '잘하는 아이', method: 'search', mistake: 0.08, pBlock4: 1, pBlock3: 0.9, tau: 0.4, beta: 0.95, depth: 2, vcf: 3, nodes: 2000, time: 400, safeMistake: true, mistakeK: 6 },
  K4: { ...base, name: '잘하는 어른', method: 'search', mistake: 0.03, pBlock4: 1, pBlock3: 1, tau: 0, beta: 1, depth: 4, vcf: 8, vcfDef: 6, nodes: 8000, time: 600, safeMistake: true, mistakeK: 6 },
};

// ANCHOR=1 이면 단계 대신 기준점 위치로 잰다(SIZE로 판 크기)
const BY_ANCHOR = process.env.ANCHOR === '1', FIX_SIZE = +(process.env.SIZE || 0);
function game(kid, stage, seed) {
  const size = FIX_SIZE || (stage <= 10 && !BY_ANCHOR ? 11 : 15), b = createBoard(size);
  const rnd = rng32(seed * 7919 + stage * 31);
  const aiP = () => { const p = BY_ANCHOR ? paramsAt(stage, 'balanced', rnd()) : paramsForStage(stage, 'balanced', rnd()); p.time = Math.min(p.time, 700); return p; };
  let turn = 1;
  for (let ply = 0; ply < size * size; ply++) {
    const m = chooseMove(b, turn, turn === 1 ? KIDS[kid] : aiP(), seed * 977 + ply * 13 + 7);
    if (!m) return { r: 0.5, n: ply };
    if (isForbidden(b, m.x, m.y, turn)) return { r: turn === 1 ? 0 : 1, n: ply, bad: true };
    play(b, m.x, m.y, turn);
    if (winLineAt(b, m.x, m.y)) return { r: turn === 1 ? 1 : 0, n: ply + 1 };
    if (!emptyCount(b)) return { r: 0.5, n: ply + 1 };
    turn = 3 - turn;
  }
  return { r: 0.5, n: size * size };
}

if (isMainThread) {
  const N = +(process.argv[2] || 16);
  const stages = (process.argv[3] || '1,5,10,15,20,30,40,50,60,70,80,90,100').split(',').map(Number);
  const kids = (process.argv[4] || 'K1,K2,K3,K4').split(',');
  const want = process.env.ANCHOR === '1' ? { K1: [1, 30], KR: [1, 30], K2: [1, 30], K3: [1, 30], K4: [1, 30] } : { K1: [1, 40], KR: [1, 70], K2: [1, 70], K3: [10, 100], K4: [40, 100] };
  const jobs = [];
  for (const k of kids) for (const st of stages) if (st >= want[k][0] && st <= want[k][1]) for (let i = 0; i < N; i++) jobs.push([k, st, i + 1]);
  const res = {}; let done = 0; const t0 = Date.now();
  const W = Math.max(1, cpus().length);
  await Promise.all(Array.from({ length: W }, (_, w) => new Promise(ok => {
    const wk = new Worker(new URL(import.meta.url), { workerData: jobs.filter((_, i) => i % W === w) });
    wk.on('message', ({ k, st, r, n, bad }) => { const key = k + '@' + st; (res[key] = res[key] || []).push({ r, n, bad }); done++; });
    wk.on('exit', ok); wk.on('error', e => { console.error(e); ok(); });
  })));
  console.log(`판 ${done}개, ${((Date.now() - t0) / 1000).toFixed(0)}초`);
  console.log('아이 승률(%)  ' + stages.map(s => String(s).padStart(5)).join(''));
  for (const k of kids) {
    const row = stages.map(st => { const a = res[k + '@' + st]; if (!a) return '    -'; const w = a.reduce((s, x) => s + x.r, 0) / a.length; return String(Math.round(w * 100)).padStart(5); }).join('');
    console.log(`${k} ${KIDS[k].name.padEnd(8, '　')}${row}`);
  }
  const bad = Object.values(res).flat().filter(x => x.bad).length; if (bad) console.log('금수 착수', bad);
  const len = stages.map(st => { const a = Object.entries(res).filter(([key]) => key.endsWith('@' + st)).flatMap(([, v]) => v); return a.length ? Math.round(a.reduce((s, x) => s + x.n, 0) / a.length) : '-'; });
  console.log('평균 수       ' + len.map(v => String(v).padStart(5)).join(''));
} else {
  for (const [k, st, seed] of workerData) { const g = game(k, st, seed); parentPort.postMessage({ k, st, ...g }); }
}
