// AI 100단계: 기준점 30개를 보간해서 만든다.
// m=방식, mi=실수, b4=상대 4 막기, b3=상대 열린3 막기, f=자기 5 완성, t=무작위 정도(τ), be=수비 가중치
// d=탐색 깊이, v=VCF 공격 한도, vd=VCF 방어 한도, n=탐색 노드 한도
const A = [
  null,
  { m: 'eval1', mi: 0.48, b4: 0.85, b3: 0.12, f: 0.95, t: 1.6, be: 0.62, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.42, b4: 0.89, b3: 0.22, f: 0.97, t: 1.4, be: 0.68, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.35, b4: 0.93, b3: 0.33, f: 1, t: 1.2, be: 0.74, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.28, b4: 0.96, b3: 0.45, f: 1, t: 1.0, be: 0.8, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.22, b4: 0.98, b3: 0.55, f: 1, t: 0.85, be: 0.85, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'search', mi: 0.45, b4: 0.98, b3: 0.48, f: 1, t: 1.1, be: 0.84, d: 2, v: 0, vd: 0, n: 800 },
  { m: 'search', mi: 0.4, b4: 0.99, b3: 0.54, f: 1, t: 1, be: 0.86, d: 2, v: 0, vd: 0, n: 1000 },
  { m: 'search', mi: 0.35, b4: 1, b3: 0.6, f: 1, t: 0.9, be: 0.88, d: 2, v: 0, vd: 0, n: 1200 },
  { m: 'search', mi: 0.31, b4: 1, b3: 0.66, f: 1, t: 0.8, be: 0.9, d: 2, v: 0, vd: 0, n: 1500 },
  { m: 'search', mi: 0.27, b4: 1, b3: 0.72, f: 1, t: 0.7, be: 0.92, d: 2, v: 0, vd: 0, n: 1800 },
  { m: 'search', mi: 0.23, b4: 1, b3: 0.77, f: 1, t: 0.6, be: 0.94, d: 2, v: 2, vd: 0, n: 2000 },
  { m: 'search', mi: 0.2, b4: 1, b3: 0.81, f: 1, t: 0.5, be: 0.95, d: 2, v: 3, vd: 0, n: 2500 },
  { m: 'search', mi: 0.18, b4: 1, b3: 0.85, f: 1, t: 0.45, be: 0.96, d: 3, v: 3, vd: 0, n: 3000 },
  { m: 'search', mi: 0.16, b4: 1, b3: 0.89, f: 1, t: 0.35, be: 0.97, d: 3, v: 4, vd: 0, n: 3500 },
  { m: 'search', mi: 0.14, b4: 1, b3: 0.92, f: 1, t: 0.3, be: 0.98, d: 3, v: 5, vd: 3, n: 4000 },
  { m: 'search', mi: 0.12, b4: 1, b3: 0.94, f: 1, t: 0.3, be: 1, d: 3, v: 6, vd: 4, n: 5000 },
  { m: 'search', mi: 0.1, b4: 1, b3: 0.95, f: 1, t: 0.25, be: 1, d: 3, v: 7, vd: 5, n: 6000 },
  { m: 'search', mi: 0.09, b4: 1, b3: 0.96, f: 1, t: 0.2, be: 1, d: 4, v: 8, vd: 6, n: 8000 },
  { m: 'search', mi: 0.08, b4: 1, b3: 0.97, f: 1, t: 0.2, be: 1, d: 4, v: 9, vd: 7, n: 9000 },
  { m: 'search', mi: 0.07, b4: 1, b3: 0.98, f: 1, t: 0.15, be: 1, d: 4, v: 10, vd: 8, n: 10000 },
  { m: 'search', mi: 0.06, b4: 1, b3: 0.99, f: 1, t: 0.1, be: 1, d: 4, v: 10, vd: 9, n: 12000 },
  { m: 'search', mi: 0.05, b4: 1, b3: 1, f: 1, t: 0.1, be: 1, d: 5, v: 11, vd: 10, n: 15000 },
  { m: 'search', mi: 0.04, b4: 1, b3: 1, f: 1, t: 0.05, be: 1, d: 5, v: 12, vd: 11, n: 17000 },
  { m: 'search', mi: 0.035, b4: 1, b3: 1, f: 1, t: 0.05, be: 1, d: 5, v: 12, vd: 12, n: 20000 },
  { m: 'search', mi: 0.03, b4: 1, b3: 1, f: 1, t: 0, be: 1, d: 6, v: 13, vd: 12, n: 25000 },
  { m: 'search', mi: 0.02, b4: 1, b3: 1, f: 1, t: 0, be: 1.05, d: 6, v: 14, vd: 13, n: 30000 },
  { m: 'search', mi: 0.015, b4: 1, b3: 1, f: 1, t: 0, be: 1.05, d: 6, v: 14, vd: 14, n: 35000 },
  { m: 'search', mi: 0.01, b4: 1, b3: 1, f: 1, t: 0, be: 1.05, d: 7, v: 15, vd: 14, n: 45000 },
  { m: 'search', mi: 0.005, b4: 1, b3: 1, f: 1, t: 0, be: 1.1, d: 7, v: 16, vd: 15, n: 55000 },
  { m: 'search', mi: 0, b4: 1, b3: 1, f: 1, t: 0, be: 1.1, d: 8, v: 16, vd: 16, n: 70000 },
];

// 단계 → 기준점 위치. 월드마다 구간을 정하고 그 안을 고르게 나눈다.
// 아이 흉내 봇 자동 대국(tools/calibrate.mjs)으로 승률이 단계마다 조금씩 떨어지도록 맞춘 값.
const WORLD_ANCHORS = [1, 3, 5, 6, 7.5, 9.5, 12, 14.5, 17.5, 23, 30];

export function anchorPos(stage) {
  const w = Math.min(10, Math.ceil(stage / 10)), k = stage - (w - 1) * 10;
  const a0 = WORLD_ANCHORS[w - 1], a1 = WORLD_ANCHORS[w];
  return a0 + (a1 - a0) * (k - 1) / 9;
}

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
  const mix = k => L0[k] + (H[k] - L0[k]) * t;
  const L = u < t ? H : L0;
  const pers = PERSONALITIES[personality] || PERSONALITIES.balanced;
  const method = L.m;
  const P = {
    method,
    mistake: Math.min(0.9, mix('mi') + (pers.mistakeAdd || 0)),
    pBlock4: mix('b4'), pBlock3: mix('b3'), pFinish: mix('f'),
    tau: Math.max(0, (L0.m === H.m ? mix('t') : L.t) + (pers.tauAdd || 0)),
    beta: mix('be'),
    depth: L.d + (method === 'search' ? (pers.depthAdd || 0) : 0),
    vcf: L.v, vcfDef: L.vd,
    nodes: method === 'search' ? Math.round(Math.max(L.n, mix('n')) * (pers.depthAdd ? 1.5 : 1)) : 0,
    time: pos >= 26 ? 1300 : 900,
    safeMistake: (u < t ? hi : lo) >= 12,
    mistakeK: method === 'search' ? 6 : 8,
    personality: pers,
    anchor: pos,
  };
  return P;
}

export function paramsForStage(stage, personality, u) { return paramsAt(anchorPos(stage), personality, u); }
