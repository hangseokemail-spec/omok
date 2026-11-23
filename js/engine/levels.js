// AI 100단계: 기준점 30개를 보간해서 만든다.
// m=방식, mi=실수, b4=상대 4 막기, b3=상대 열린3 막기, f=자기 5 완성, t=무작위 정도(τ), be=수비 가중치
// d=탐색 깊이, v=VCF 공격 한도, vd=VCF 방어 한도, n=탐색 노드 한도
const A = [
  null,
  { m: 'near', mi: 0, b4: 0.00, b3: 0.00, f: 0.20, t: 3, be: 0.2, d: 0, v: 0, vd: 0, n: 0 },
  { m: 'near', mi: 0, b4: 0.10, b3: 0.00, f: 0.30, t: 3, be: 0.2, d: 0, v: 0, vd: 0, n: 0 },
  { m: 'weighted', mi: 0, b4: 0.20, b3: 0.00, f: 0.40, t: 1.5, be: 0.2, d: 0, v: 0, vd: 0, n: 0 },
  { m: 'weighted', mi: 0, b4: 0.30, b3: 0.05, f: 0.50, t: 1.3, be: 0.3, d: 0, v: 0, vd: 0, n: 0 },
  { m: 'weighted', mi: 0, b4: 0.40, b3: 0.10, f: 0.60, t: 1.1, be: 0.4, d: 0, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.50, b4: 0.50, b3: 0.15, f: 0.70, t: 2.0, be: 0.7, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.45, b4: 0.55, b3: 0.20, f: 0.75, t: 1.8, be: 0.7, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.40, b4: 0.60, b3: 0.25, f: 0.80, t: 1.6, be: 0.75, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.35, b4: 0.65, b3: 0.30, f: 0.85, t: 1.4, be: 0.8, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.30, b4: 0.70, b3: 0.35, f: 0.90, t: 1.2, be: 0.8, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.26, b4: 0.75, b3: 0.40, f: 0.92, t: 1.0, be: 0.9, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.22, b4: 0.80, b3: 0.45, f: 0.94, t: 0.9, be: 0.9, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.19, b4: 0.85, b3: 0.50, f: 0.96, t: 0.8, be: 0.9, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.16, b4: 0.88, b3: 0.55, f: 0.98, t: 0.7, be: 0.95, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'eval1', mi: 0.14, b4: 0.90, b3: 0.60, f: 1.00, t: 0.6, be: 0.95, d: 1, v: 0, vd: 0, n: 0 },
  { m: 'search', mi: 0.12, b4: 0.92, b3: 0.65, f: 1, t: 0.6, be: 0.95, d: 2, v: 0, vd: 0, n: 1500 },
  { m: 'search', mi: 0.10, b4: 0.94, b3: 0.70, f: 1, t: 0.5, be: 0.95, d: 2, v: 0, vd: 0, n: 2000 },
  { m: 'search', mi: 0.09, b4: 0.96, b3: 0.75, f: 1, t: 0.45, be: 1, d: 2, v: 2, vd: 0, n: 2500 },
  { m: 'search', mi: 0.08, b4: 0.97, b3: 0.80, f: 1, t: 0.4, be: 1, d: 2, v: 2, vd: 0, n: 3000 },
  { m: 'search', mi: 0.07, b4: 0.98, b3: 0.85, f: 1, t: 0.35, be: 1, d: 2, v: 3, vd: 0, n: 3500 },
  { m: 'search', mi: 0.06, b4: 0.99, b3: 0.88, f: 1, t: 0.3, be: 1, d: 3, v: 3, vd: 0, n: 4000 },
  { m: 'search', mi: 0.05, b4: 1, b3: 0.90, f: 1, t: 0.25, be: 1, d: 3, v: 5, vd: 0, n: 5000 },
  { m: 'search', mi: 0.04, b4: 1, b3: 0.92, f: 1, t: 0.2, be: 1, d: 4, v: 7, vd: 0, n: 8000 },
  { m: 'search', mi: 0.03, b4: 1, b3: 0.94, f: 1, t: 0.15, be: 1, d: 4, v: 9, vd: 6, n: 10000 },
  { m: 'search', mi: 0.02, b4: 1, b3: 0.96, f: 1, t: 0.1, be: 1, d: 4, v: 11, vd: 8, n: 12000 },
  { m: 'search', mi: 0.015, b4: 1, b3: 0.97, f: 1, t: 0, be: 1, d: 5, v: 12, vd: 9, n: 15000 },
  { m: 'search', mi: 0.01, b4: 1, b3: 0.98, f: 1, t: 0, be: 1, d: 5, v: 13, vd: 10, n: 20000 },
  { m: 'search', mi: 0.005, b4: 1, b3: 0.99, f: 1, t: 0, be: 1.05, d: 6, v: 14, vd: 11, n: 30000 },
  { m: 'search', mi: 0.002, b4: 1, b3: 1, f: 1, t: 0, be: 1.05, d: 6, v: 15, vd: 12, n: 40000 },
  { m: 'search', mi: 0, b4: 1, b3: 1, f: 1, t: 0, be: 1.1, d: 7, v: 16, vd: 14, n: 60000 },
];

// 월드별 기준점 범위 (아래쪽을 촘촘하게)
const WORLD_ANCHORS = [1, 3, 5, 8, 11, 14, 17, 20, 23, 26, 30];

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

export function paramsAt(pos, personality = 'balanced') {
  const lo = Math.max(1, Math.floor(pos)), hi = Math.min(30, Math.ceil(pos)), t = pos - lo;
  const L = A[lo], H = A[hi];
  const mix = k => L[k] + (H[k] - L[k]) * t;
  const pers = PERSONALITIES[personality] || PERSONALITIES.balanced;
  const method = L.m;
  const P = {
    method,
    mistake: Math.min(0.9, mix('mi') + (pers.mistakeAdd || 0)),
    pBlock4: mix('b4'), pBlock3: mix('b3'), pFinish: mix('f'),
    tau: Math.max(0, (method === L.m && L.m === H.m ? mix('t') : L.t) + (pers.tauAdd || 0)),
    beta: mix('be'),
    depth: L.d + (method === 'search' ? (pers.depthAdd || 0) : 0),
    vcf: L.v, vcfDef: L.vd,
    nodes: Math.round(L.n + (H.n - L.n) * t) * (pers.depthAdd ? 1.5 : 1),
    time: pos >= 26 ? 1300 : 900,
    safeMistake: pos >= 21,
    mistakeK: pos >= 16 ? 6 : 8,
    personality: pers,
    anchor: pos,
  };
  return P;
}

export function paramsForStage(stage, personality) { return paramsAt(anchorPos(stage), personality); }
