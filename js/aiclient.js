// AI 워커 호출 (워커를 못 쓰는 브라우저에서는 화면 스레드에서 계산)
let worker = null, seq = 0, broken = false;
const pend = new Map();

function ensure() {
  if (worker || broken) return worker;
  try {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { const p = pend.get(e.data.id); if (!p) return; pend.delete(e.data.id); e.data.ok ? p.ok(e.data.result) : p.no(new Error(e.data.error)); };
    worker.onerror = (e) => { console.warn('worker error', e.message); broken = true; worker = null; for (const [id, p] of pend) { pend.delete(id); fallback(p.msg).then(p.ok, p.no); } };
  } catch (e) { broken = true; worker = null; }
  return worker;
}
async function fallback(msg) {
  const core = await import('./engine/core.js'), ai = await import('./engine/ai.js'), lv = await import('./engine/levels.js');
  const b = core.boardFromState(msg.state);
  if (msg.type === 'move') return ai.chooseMove(b, msg.me, msg.anchor ? lv.paramsAt(msg.anchor, msg.personality) : lv.paramsForStage(msg.stage, msg.personality, Math.random(), msg.ease || 0, msg.rule), msg.seed, msg.bans || []);
  if (msg.type === 'hint') return ai.hint(b, msg.me, msg.bans || []);
  if (msg.type === 'review') return ai.review(msg.state.moves, msg.state.size, msg.state.rocks || [], msg.me, core.createBoard, msg.startPly || 0, msg.rule || null);
}
export function askAI(msg) {
  const w = ensure();
  if (!w) return fallback(msg);
  return new Promise((ok, no) => { const id = ++seq; pend.set(id, { ok, no, msg }); w.postMessage({ id, ...msg }); });
}
// 진행 중인 계산을 버리고 새로 시작 (무르기·새 게임)
export function resetAI() { if (worker) { worker.terminate(); worker = null; } for (const [id, p] of pend) { pend.delete(id); p.no(new Error('cancelled')); } }
