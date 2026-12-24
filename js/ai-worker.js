// AI 계산은 화면이 멈추지 않도록 별도 스레드(Web Worker)에서 한다.
import { boardFromState, createBoard } from './engine/core.js';
import { chooseMove, hint, review } from './engine/ai.js';
import { paramsForStage, paramsAt } from './engine/levels.js';

self.onmessage = (e) => {
  const { id, type, state, me } = e.data;
  const t0 = Date.now();
  try {
    const b = boardFromState(state);
    let result;
    if (type === 'move') {
      const P = e.data.anchor ? paramsAt(e.data.anchor, e.data.personality) : paramsForStage(e.data.stage, e.data.personality, Math.random(), e.data.ease || 0, e.data.rule);
      result = chooseMove(b, me, P, e.data.seed || (Date.now() & 0xffffff), e.data.bans || []);
    } else if (type === 'hint') {
      result = hint(b, me, e.data.bans || []);
    } else if (type === 'review') {
      result = review(state.moves, state.size, state.rocks || [], me, createBoard, e.data.startPly || 0, e.data.rule || null);
    }
    self.postMessage({ id, ok: true, result, ms: Date.now() - t0 });
  } catch (err) {
    self.postMessage({ id, ok: false, error: String(err && err.stack || err) });
  }
};
