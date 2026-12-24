// AI 100단계: 기준점 30개를 보간해서 만든다.
// 기본기(5목 완성 f · 상대 4 막기 b4 · 상대 연속 열린 3(●●●) 막기 b3)는 1단계부터 항상 한다.
// 단계가 오를수록 늘어나는 것:
//   b3s=띈 열린 3(●●_●) 알아보기, o4=내 열린 3을 열린 4로, at=공격 의욕, mf=내 4-3 노리기,
//   bf=상대 4-3 자리 미리 막기(내다보기), mi=실수(급하지 않은 수에서만), mk=실수 후보 수, t=무작위 정도(τ), be=수비 가중치,
//   m=방식(eval1 한 수 평가 / search 수읽기), d=탐색 깊이, v=VCF 공격 한도, vd=VCF 방어 한도, n=탐색 노드 한도
const A = [
  null,
  { m: 'eval1', mi: 0.6, b4: 1, b3: 1, bf: 0.05, f: 1, t: 2.2, be: 0.15, at: 0.25, o4: 0.45, mk: 16, mf: 0.1, b3s: 0.5, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.42, b4: 1, b3: 1, bf: 0.22, f: 1, t: 1.4, be: 0.55, at: 0.5, o4: 0.75, mk: 11, mf: 0.35, b3s: 0.6, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.35, b4: 1, b3: 1, bf: 0.33, f: 1, t: 1.2, be: 0.65, at: 0.65, o4: 0.85, mk: 10, mf: 0.5, b3s: 0.7, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.28, b4: 1, b3: 1, bf: 0.45, f: 1, t: 1.0, be: 0.75, at: 0.8, o4: 0.95, mk: 9, mf: 0.65, b3s: 0.8, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.22, b4: 1, b3: 1, bf: 0.55, f: 1, t: 0.85, be: 0.85, at: 0.85, o4: 1, mk: 8, mf: 0.7, b3s: 0.8, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'search', mi: 0.45, b4: 1, b3: 1, bf: 0.48, f: 1, t: 1.1, be: 0.84, mf: 0.75, b3s: 0.85, at: 0.9, d: 2, v: 0, vd: 0, n: 800 },
  { m: 'search', mi: 0.4, b4: 1, b3: 1, bf: 0.54, f: 1, t: 1, be: 0.86, b3s: 0.9, mf: 0.8, at: 0.95, d: 2, v: 0, vd: 0, n: 1000 },
  { m: 'search', mi: 0.35, b4: 1, b3: 1, bf: 0.6, f: 1, t: 0.9, be: 0.88, b3s: 0.94, mf: 0.85, d: 2, v: 0, vd: 0, n: 1200 },
  { m: 'search', mi: 0.31, b4: 1, b3: 1, bf: 0.66, f: 1, t: 0.8, be: 0.9, b3s: 0.97, mf: 0.9, d: 2, v: 0, vd: 0, n: 1500 },
  { m: 'search', mi: 0.27, b4: 1, b3: 1, bf: 0.72, f: 1, t: 0.7, be: 0.92, mf: 0.95, d: 2, v: 0, vd: 0, n: 1800 },
  { m: 'search', mi: 0.23, b4: 1, b3: 1, bf: 0.77, f: 1, t: 0.6, be: 0.94, d: 2, v: 2, vd: 0, n: 2000 },
  { m: 'search', mi: 0.2, b4: 1, b3: 1, bf: 0.81, f: 1, t: 0.5, be: 0.95, d: 2, v: 3, vd: 0, n: 2500 },
  { m: 'search', mi: 0.18, b4: 1, b3: 1, bf: 0.85, f: 1, t: 0.45, be: 0.96, d: 3, v: 3, vd: 0, n: 3000 },
  { m: 'search', mi: 0.16, b4: 1, b3: 1, bf: 0.89, f: 1, t: 0.35, be: 0.97, d: 3, v: 4, vd: 0, n: 3500 },
  { m: 'search', mi: 0.14, b4: 1, b3: 1, bf: 0.92, f: 1, t: 0.3, be: 0.98, d: 3, v: 5, vd: 3, n: 4000 },
  { m: 'search', mi: 0.12, b4: 1, b3: 1, bf: 0.94, f: 1, t: 0.3, be: 1, d: 3, v: 6, vd: 4, n: 5000 },
  { m: 'search', mi: 0.1, b4: 1, b3: 1, bf: 0.95, f: 1, t: 0.25, be: 1, d: 3, v: 7, vd: 5, n: 6000 },
  { m: 'search', mi: 0.09, b4: 1, b3: 1, bf: 0.96, f: 1, t: 0.2, be: 1, d: 4, v: 8, vd: 6, n: 8000 },
  { m: 'search', mi: 0.08, b4: 1, b3: 1, bf: 0.97, f: 1, t: 0.2, be: 1, d: 4, v: 9, vd: 7, n: 9000 },
  { m: 'search', mi: 0.07, b4: 1, b3: 1, bf: 0.98, f: 1, t: 0.15, be: 1, d: 4, v: 10, vd: 8, n: 10000 },
  { m: 'search', mi: 0.06, b4: 1, b3: 1, bf: 0.99, f: 1, t: 0.1, be: 1, d: 4, v: 10, vd: 9, n: 12000 },
  { m: 'search', mi: 0.05, b4: 1, b3: 1, bf: 1, f: 1, t: 0.1, be: 1, d: 5, v: 11, vd: 10, n: 15000 },
  { m: 'search', mi: 0.04, b4: 1, b3: 1, bf: 1, f: 1, t: 0.05, be: 1, d: 5, v: 12, vd: 11, n: 17000 },
  { m: 'search', mi: 0.035, b4: 1, b3: 1, bf: 1, f: 1, t: 0.05, be: 1, d: 5, v: 12, vd: 12, n: 20000 },
  { m: 'search', mi: 0.03, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1, d: 6, v: 13, vd: 12, n: 25000 },
  { m: 'search', mi: 0.02, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1.05, d: 6, v: 14, vd: 13, n: 30000 },
  { m: 'search', mi: 0.015, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1.05, d: 6, v: 14, vd: 14, n: 35000 },
  { m: 'search', mi: 0.01, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1.05, d: 7, v: 15, vd: 14, n: 45000 },
  { m: 'search', mi: 0.005, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1.1, d: 7, v: 16, vd: 15, n: 55000 },
  { m: 'search', mi: 0, b4: 1, b3: 1, bf: 1, f: 1, t: 0, be: 1.1, d: 8, v: 16, vd: 16, n: 70000 },
];

// 단계 → 기준점 위치. 월드마다 구간을 정하고 그 안을 고르게 나눈다.
// 아이 흉내 봇 자동 대국(tools/calibrate.mjs)으로 승률이 단계마다 조금씩 떨어지도록 맞춘 값.
const WORLD_ANCHORS = [1, 3, 5, 6, 7.5, 9.5, 12, 14.5, 17.5, 23, 30];

export function anchorPos(stage) {
  const w = Math.min(10, Math.ceil(stage / 10)), k = stage - (w - 1) * 10;
  const a0 = WORLD_ANCHORS[w - 1], a1 = WORLD_ANCHORS[w];
  return a0 + (a1 - a0) * (k - 1) / 9;
}

// 단계 안에서만 비켜 놓는 값. 백 도전전은 나중에 두는 쪽이라 낮추고(69단계 승률이 앞뒤보다 뚝 떨어졌다)
const POS_SHIFT = { 69: -8, 79: -8, 89: -4, 99: -5 };
// 먹물 규칙에서는 AI도 가린 돌을 못 봐서 그만큼 올린다
const RULE_SHIFT = { ink: 2 };
export const stagePos = stage => Math.max(1, anchorPos(stage) + (POS_SHIFT[stage] || 0));

export const PERSONALITIES = {
  balanced: { name: '균형형', atk: 1, def: 1 },
  calm: { name: '느긋함', atk: 0.9, def: 0.85, mistakeAdd: 0.03 },
  diag: { name: '대각선 좋아함', atk: 1, def: 0.95, diag: 1.7 },
  defense: { name: '수비형', atk: 0.85, def: 1.35 },
  attack: { name: '공격형', atk: 1.4, def: 0.85 },
  tricky: { name: '변칙형', atk: 1.1, def: 1, tauAdd: 0.25 },
  wall: { name: '철벽 수비형', atk: 0.9, def: 1.6 },
  reader: { name: '수읽기형', atk: 1, def: 1.05, depthAdd: 1 },
  perfect: { name: '완벽형', atk: 1.05, def: 1.1, depthAdd: 1 },
};

// u: 0~1 난수. 두 기준점 사이에서는 방식·깊이·연속4 같은 '켜고 끄는' 값을 위쪽 기준점 것으로 t 확률만큼 쓴다
// (수마다 새로 정해서, 기준점이 바뀌는 곳에서 갑자기 어려워지지 않게)
export function paramsAt(pos, personality = 'balanced', u = Math.random()) {
  const lo = Math.max(1, Math.floor(pos)), hi = Math.min(30, Math.ceil(pos)), t = pos - lo;
  const L0 = A[lo], H = A[hi];
  const mix = (k, d) => (L0[k] ?? d) + ((H[k] ?? d) - (L0[k] ?? d)) * t;
  const L = u < t ? H : L0;
  const pers = PERSONALITIES[personality] || PERSONALITIES.balanced;
  const method = L.m;
  const P = {
    method,
    mistake: Math.min(0.9, mix('mi') + (pers.mistakeAdd || 0)),
    pBlock4: mix('b4'), pBlock3: mix('b3'), pFork: mix('bf'), pFinish: mix('f'), pOpen4: mix('o4', 1), atkMul: mix('at', 1), pMyFork: mix('mf', 1), pBlockSplit: mix('b3s', 1),
    tau: Math.max(0, (L0.m === H.m ? mix('t') : L.t) + (pers.tauAdd || 0)),
    beta: mix('be'),
    depth: L.d + (method === 'search' ? (pers.depthAdd || 0) : 0),
    vcf: L.v, vcfDef: L.vd,
    nodes: method === 'search' ? Math.round(Math.max(L.n, mix('n')) * (pers.depthAdd ? 1.5 : 1)) : 0,
    time: pos >= 26 ? 1300 : 900,
    safeMistake: (u < t ? hi : lo) >= 12,
    mistakeK: method === 'search' ? 6 : Math.round(mix('mk', 8)),
    personality: pers,
    anchor: pos,
  };
  return P;
}

// ease: 0~2. 첫 다섯 단계와 몇 번 진 단계에서 AI가 덜 노리게 한다.
// 상대 4와 이어진 열린 3을 막는 기본기는 그대로 두고, 급하지 않은 수의 실수와 공격 의욕만 만진다
const STAGE_EASE = { 1: 1.7, 2: 1.3, 3: 1.3, 4: 0.7, 5: 1 };
export function paramsForStage(stage, personality, u, ease = 0, rule = null) {
  const P = paramsAt(stagePos(stage) + (RULE_SHIFT[rule] || 0), personality, u), e = Math.min(2.2, ease + (STAGE_EASE[stage] || 0));
  if (e > 0) {
    P.mistake = Math.min(0.92, P.mistake + 0.16 * e); P.mistakeK = Math.round(P.mistakeK * (1 + 0.5 * e));
    P.atkMul *= 1 - 0.38 * e; P.pMyFork *= Math.max(0, 1 - 0.5 * e); P.pOpen4 *= 1 - 0.4 * e;
  }
  return P;
}
