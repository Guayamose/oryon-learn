/*
  Utilidades compartidas por los interactivos de m06-l20 (métodos adaptativos).
  Módulo puro (sin React ni el kit): se puede probar con Node. Contiene
    - superficies 2D (cuenco girado, Rosenbrock, Beale, silla entre dos pozos),
    - los seis optimizadores con una interfaz común (SGD, momentum, Nesterov, AdaGrad, RMSProp, Adam),
    - el flujo de gradientes estacionario de la figura de la corrección de sesgo,
    - el clasificador logístico con rasgos dispersos de la última figura.
*/

export type Vec = number[];

/** Aleatoriedad con semilla (mulberry32 + Box-Muller): las figuras son reproducibles. */
export function makeRng(seed = 1) {
  let a = seed >>> 0;
  const uniform = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let spare: number | null = null;
  const normal = () => {
    if (spare !== null) {
      const s = spare;
      spare = null;
      return s;
    }
    let u = 0;
    let v = 0;
    while (u === 0) u = uniform();
    while (v === 0) v = uniform();
    const r = Math.sqrt(-2 * Math.log(u));
    spare = r * Math.sin(2 * Math.PI * v);
    return r * Math.cos(2 * Math.PI * v);
  };
  return { uniform, normal };
}

/** Un color por método, el mismo en todas las figuras y en el texto. */
export const COL = {
  sgd: 'var(--viz-1)',
  mom: 'var(--viz-4)',
  nag: 'var(--viz-7)',
  adagrad: 'var(--viz-3)',
  rmsprop: 'var(--viz-5)',
  adam: 'var(--viz-2)',
  truth: 'var(--ink-2)',
  x1: 'var(--viz-2)',
  x2: 'var(--viz-3)',
} as const;

export type OptId = 'sgd' | 'mom' | 'nag' | 'adagrad' | 'rmsprop' | 'adam';

export const OPTS: { id: OptId; name: string; short: string; color: string; adaptive: boolean }[] = [
  { id: 'sgd', name: 'SGD', short: 'SGD', color: COL.sgd, adaptive: false },
  { id: 'mom', name: 'Momentum', short: 'Mom.', color: COL.mom, adaptive: false },
  { id: 'nag', name: 'Nesterov', short: 'Nest.', color: COL.nag, adaptive: false },
  { id: 'adagrad', name: 'AdaGrad', short: 'AdaGrad', color: COL.adagrad, adaptive: true },
  { id: 'rmsprop', name: 'RMSProp', short: 'RMSProp', color: COL.rmsprop, adaptive: true },
  { id: 'adam', name: 'Adam', short: 'Adam', color: COL.adam, adaptive: true },
];

/* ------------------------------------------------------------------ */
/* Superficies                                                         */
/* ------------------------------------------------------------------ */

export type SurfaceId = 'bowl' | 'rosen' | 'beale' | 'well';

export interface Surface {
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => [number, number];
  start: [number, number];
  win: { x: [number, number]; y: [number, number] };
  levels: number[];
  minima: [number, number][];
  /** escala típica del gradiente, para el ruido relativo */
  gscale: number;
  /** pasos por defecto: [clásicos, adaptativos] */
  etaC: number;
  etaA: number;
  note: string;
}

export function bowlSurface(kappa: number, thetaDeg: number): Surface {
  const th = (thetaDeg * Math.PI) / 180;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const lo = 1 / kappa;
  const f = (x: number, y: number) => {
    const u = c * x + s * y;
    const w = -s * x + c * y;
    return 0.5 * (lo * u * u + w * w);
  };
  const grad = (x: number, y: number): [number, number] => {
    const u = c * x + s * y;
    const w = -s * x + c * y;
    const gu = lo * u;
    return [c * gu - s * w, s * gu + c * w];
  };
  return {
    f,
    grad,
    start: [2.4, 0.9],
    win: { x: [-3, 3], y: [-1.8, 1.8] },
    levels: [0.005, 0.02, 0.05, 0.1, 0.2, 0.35, 0.55],
    minima: [[0, 0]],
    gscale: 1,
    etaC: 1,
    etaA: 0.1,
    note: 'Cuenco cuadrático con curvaturas $1/\\kappa$ y $1$, girado un ángulo $\\theta$.',
  };
}

const ROSEN_B = 100;
export const SURFACES: Record<Exclude<SurfaceId, 'bowl'>, Surface> = {
  rosen: {
    f: (x, y) => (1 - x) ** 2 + ROSEN_B * (y - x * x) ** 2,
    grad: (x, y) => [-2 * (1 - x) - 4 * ROSEN_B * x * (y - x * x), 2 * ROSEN_B * (y - x * x)],
    start: [-1.2, 1],
    win: { x: [-2, 2], y: [-0.6, 2.8] },
    levels: [0.3, 1, 3, 10, 30, 100, 300, 1000],
    minima: [[1, 1]],
    gscale: 40,
    etaC: 0.002,
    etaA: 0.05,
    note: 'Valle curvo de Rosenbrock, $f = (1-x)^2 + 100(y - x^2)^2$.',
  },
  beale: {
    f: (x, y) => (1.5 - x + x * y) ** 2 + (2.25 - x + x * y * y) ** 2 + (2.625 - x + x * y ** 3) ** 2,
    grad: (x, y) => {
      const a = 1.5 - x + x * y;
      const b = 2.25 - x + x * y * y;
      const c = 2.625 - x + x * y ** 3;
      return [2 * a * (y - 1) + 2 * b * (y * y - 1) + 2 * c * (y ** 3 - 1), 2 * a * x + 4 * b * x * y + 6 * c * x * y * y];
    },
    start: [-2.5, 2],
    win: { x: [-4, 4.5], y: [-3, 3] },
    levels: [0.1, 0.5, 2, 8, 30, 100, 400, 1500],
    minima: [[3, 0.5]],
    gscale: 8,
    etaC: 0.001,
    etaA: 0.5,
    note: 'Función de Beale: mínimo en $(3, 0.5)$ al fondo de un valle largo y casi plano.',
  },
  well: {
    f: (x, y) => 0.1 * (x * x - 1) ** 2 + 0.5 * y * y,
    grad: (x, y) => [0.4 * x * (x * x - 1), y],
    start: [0.004, 1.2],
    win: { x: [-1.8, 1.8], y: [-1.4, 1.4] },
    levels: [0.005, 0.02, 0.05, 0.1, 0.2, 0.4, 0.8],
    minima: [
      [-1, 0],
      [1, 0],
    ],
    gscale: 0.3,
    etaC: 0.1,
    etaA: 0.04,
    note: 'Silla en el origen entre dos pozos, $f = 0.1(x^2 - 1)^2 + y^2/2$: el gradiente es minúsculo cerca de la cresta.',
  },
};

/* ------------------------------------------------------------------ */
/* Optimizadores                                                       */
/* ------------------------------------------------------------------ */

export interface OptParams {
  etaC: number;
  etaA: number;
  /** inercia de momentum, Nesterov y primer momento de Adam */
  beta1: number;
  /** olvido del segundo momento de RMSProp y Adam */
  beta2: number;
  eps: number;
}

export interface Optimizer {
  /** devuelve el nuevo punto a partir del actual y de la función que da el gradiente (con ruido) */
  step: (x: Vec, grad: (p: Vec) => Vec) => Vec;
}

/** Los seis métodos con la convención de PyTorch (momentum sin amortiguación, Adam con corrección de sesgo). */
export function makeOpt(id: OptId, n: number, P: OptParams): Optimizer {
  const zeros = () => new Array(n).fill(0);
  let m = zeros();
  let v = zeros();
  let t = 0;
  switch (id) {
    case 'sgd':
      return { step: (x, grad) => { const g = grad(x); return x.map((xi, i) => xi - P.etaC * g[i]); } };
    case 'mom':
      return {
        step: (x, grad) => {
          const g = grad(x);
          m = m.map((mi, i) => P.beta1 * mi + g[i]);
          return x.map((xi, i) => xi - P.etaC * m[i]);
        },
      };
    case 'nag':
      return {
        step: (x, grad) => {
          const look = x.map((xi, i) => xi - P.etaC * P.beta1 * m[i]);
          const g = grad(look);
          m = m.map((mi, i) => P.beta1 * mi + g[i]);
          return x.map((xi, i) => xi - P.etaC * m[i]);
        },
      };
    case 'adagrad':
      return {
        step: (x, grad) => {
          const g = grad(x);
          v = v.map((vi, i) => vi + g[i] * g[i]);
          return x.map((xi, i) => xi - (P.etaA * g[i]) / (Math.sqrt(v[i]) + P.eps));
        },
      };
    case 'rmsprop':
      return {
        step: (x, grad) => {
          const g = grad(x);
          v = v.map((vi, i) => P.beta2 * vi + (1 - P.beta2) * g[i] * g[i]);
          return x.map((xi, i) => xi - (P.etaA * g[i]) / (Math.sqrt(v[i]) + P.eps));
        },
      };
    case 'adam':
      return {
        step: (x, grad) => {
          const g = grad(x);
          t += 1;
          m = m.map((mi, i) => P.beta1 * mi + (1 - P.beta1) * g[i]);
          v = v.map((vi, i) => P.beta2 * vi + (1 - P.beta2) * g[i] * g[i]);
          const c1 = 1 - Math.pow(P.beta1, t);
          const c2 = 1 - Math.pow(P.beta2, t);
          return x.map((xi, i) => xi - (P.etaA * (m[i] / c1)) / (Math.sqrt(v[i] / c2) + P.eps));
        },
      };
  }
}

export interface Run {
  pts: [number, number][];
  fs: number[];
  /** índice del primer paso en que el método se sale de rango (NaN o desbordamiento), o null */
  divergedAt: number | null;
}

/** Ejecuta un método sobre una superficie con ruido gaussiano aditivo de desviación sigma·gscale. */
export function runOnSurface(
  surf: Surface,
  id: OptId,
  P: OptParams,
  steps: number,
  sigma: number,
  seed: number,
): Run {
  const rng = makeRng(seed);
  const opt = makeOpt(id, 2, P);
  const noise = sigma * surf.gscale;
  const grad = (p: Vec): Vec => {
    const [gx, gy] = surf.grad(p[0], p[1]);
    return noise > 0 ? [gx + noise * rng.normal(), gy + noise * rng.normal()] : [gx, gy];
  };
  let x: Vec = [surf.start[0], surf.start[1]];
  const pts: [number, number][] = [[x[0], x[1]]];
  const fs = [surf.f(x[0], x[1])];
  let divergedAt: number | null = null;
  for (let k = 1; k <= steps; k++) {
    if (divergedAt === null) {
      x = opt.step(x, grad);
      if (!Number.isFinite(x[0]) || !Number.isFinite(x[1]) || Math.abs(x[0]) > 1e4 || Math.abs(x[1]) > 1e4) {
        divergedAt = k;
        x = pts[k - 1].slice() as Vec;
      }
    }
    pts.push([x[0], x[1]]);
    fs.push(surf.f(x[0], x[1]));
  }
  return { pts, fs, divergedAt };
}

/* ------------------------------------------------------------------ */
/* Dos parámetros con escalas muy distintas (pasos por coordenada)     */
/* ------------------------------------------------------------------ */

export type AdaptId = 'adagrad' | 'rmsprop' | 'adam';

export interface CoordTrace {
  /** por iteración t = 1..T y coordenada i: gradiente, √v usado en el paso, multiplicador η/(√v + ε) y desplazamiento */
  g: number[][];
  sqrtV: number[][];
  mult: number[][];
  dx: number[][];
  x: number[][];
}

/**
 * Cuadrática f = ½ Σ a_i (x_i − 1)² con a = (a1, a2) muy distintas, más ruido gaussiano relativo al gradiente inicial.
 * Los tres métodos usan las fórmulas del texto; para Adam, √v es √v̂ (ya corregida).
 */
export function coordTrace(
  id: AdaptId,
  a: [number, number],
  eta: number,
  beta1: number,
  beta2: number,
  eps: number,
  sigma: number,
  T: number,
  seed: number,
): CoordTrace {
  const rng = makeRng(seed);
  const x = [0, 0];
  let m = [0, 0];
  let v = [0, 0];
  const tr: CoordTrace = { g: [], sqrtV: [], mult: [], dx: [], x: [[0, 0]] };
  for (let t = 1; t <= T; t++) {
    const g = x.map((xi, i) => a[i] * (xi - 1) + sigma * a[i] * rng.normal());
    let sv: number[];
    let dir: number[];
    if (id === 'adagrad') {
      v = v.map((vi, i) => vi + g[i] * g[i]);
      sv = v.map(Math.sqrt);
      dir = g;
    } else if (id === 'rmsprop') {
      v = v.map((vi, i) => beta2 * vi + (1 - beta2) * g[i] * g[i]);
      sv = v.map(Math.sqrt);
      dir = g;
    } else {
      m = m.map((mi, i) => beta1 * mi + (1 - beta1) * g[i]);
      v = v.map((vi, i) => beta2 * vi + (1 - beta2) * g[i] * g[i]);
      const c1 = 1 - Math.pow(beta1, t);
      const c2 = 1 - Math.pow(beta2, t);
      sv = v.map((vi) => Math.sqrt(vi / c2));
      dir = m.map((mi) => mi / c1);
    }
    const mult = sv.map((s) => eta / (s + eps));
    const dx = dir.map((d, i) => -mult[i] * d);
    tr.g.push(g);
    tr.sqrtV.push(sv);
    tr.mult.push(mult);
    tr.dx.push(dx);
    x[0] += dx[0];
    x[1] += dx[1];
    tr.x.push([x[0], x[1]]);
  }
  return tr;
}

/* ------------------------------------------------------------------ */
/* Flujo estacionario y corrección de sesgo                            */
/* ------------------------------------------------------------------ */

export interface BiasTrace {
  t: number[];
  g: number[];
  m: number[];
  mHat: number[];
  v: number[];
  vHat: number[];
  /** |Δ_t| / η con y sin corrección (ε = 0) */
  stepFix: (number | null)[];
  stepRaw: (number | null)[];
  /** valores esperados exactos E[m_t] y E[v_t] para un flujo g_t ~ N(mu, sigma²) */
  Em: number[];
  Ev: number[];
}

export function biasTrace(mu: number, sigma: number, beta1: number, beta2: number, T: number, seed: number): BiasTrace {
  const rng = makeRng(seed);
  const o: BiasTrace = { t: [], g: [], m: [], mHat: [], v: [], vHat: [], stepFix: [], stepRaw: [], Em: [], Ev: [] };
  let m = 0;
  let v = 0;
  for (let t = 1; t <= T; t++) {
    const g = mu + sigma * rng.normal();
    m = beta1 * m + (1 - beta1) * g;
    v = beta2 * v + (1 - beta2) * g * g;
    const c1 = 1 - Math.pow(beta1, t);
    const c2 = 1 - Math.pow(beta2, t);
    o.t.push(t);
    o.g.push(g);
    o.m.push(m);
    o.mHat.push(m / c1);
    o.v.push(v);
    o.vHat.push(v / c2);
    o.stepRaw.push(v > 0 ? Math.abs(m) / Math.sqrt(v) : null);
    o.stepFix.push(v > 0 ? Math.abs(m / c1) / Math.sqrt(v / c2) : null);
    o.Em.push(c1 * mu);
    o.Ev.push(c2 * (mu * mu + sigma * sigma));
  }
  return o;
}

/* ------------------------------------------------------------------ */
/* Regresión logística con rasgos dispersos                            */
/* ------------------------------------------------------------------ */

export interface SparseData {
  d: number;
  T: number;
  /** probabilidad de que cada rasgo esté activo (decreciente) */
  p: number[];
  wStar: number[];
  /** ejemplo t: índices activos (valor 1) y etiqueta ±1 */
  idx: number[][];
  y: number[];
}

/** Rasgos binarios con frecuencias p_i = 0.9 · i^(−s); los raros pesan más (son los decisivos). */
export function makeSparse(d: number, T: number, s: number, seed: number): SparseData {
  const rng = makeRng(seed);
  const p = Array.from({ length: d }, (_, i) => 0.9 * Math.pow(i + 1, -s));
  const wStar = Array.from({ length: d }, (_, i) => (rng.uniform() < 0.5 ? -1 : 1) * (0.8 + 3.2 * (i / (d - 1)) ** 1.3));
  const idx: number[][] = [];
  const y: number[] = [];
  while (idx.length < T) {
    const act: number[] = [];
    for (let i = 0; i < d; i++) if (rng.uniform() < p[i]) act.push(i);
    if (act.length === 0) continue;
    const z = act.reduce((acc, i) => acc + wStar[i], 0);
    idx.push(act);
    y.push(rng.uniform() < 1 / (1 + Math.exp(-z)) ? 1 : -1);
  }
  return { d, T, p, wStar, idx, y };
}

const logistic = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));
const logLoss = (z: number, y: number) => (y * z >= 0 ? Math.log1p(Math.exp(-y * z)) : -y * z + Math.log1p(Math.exp(y * z)));

export interface SparseRun {
  /** pérdida de cada ejemplo (antes de actualizar) */
  loss: number[];
  /** pesos muestreados cada `every` pasos: W[b][i] */
  W: number[][];
  every: number;
  final: number[];
}

export function runSparse(data: SparseData, method: 'sgd' | 'adagrad', eta: number, bins = 60): SparseRun {
  const { d, T, idx, y } = data;
  const w = new Array(d).fill(0);
  const G = new Array(d).fill(0);
  const every = Math.max(1, Math.floor(T / bins));
  const loss: number[] = [];
  const W: number[][] = [];
  for (let t = 0; t < T; t++) {
    const act = idx[t];
    const z = act.reduce((a, i) => a + w[i], 0);
    loss.push(logLoss(z, y[t]));
    // gradiente de log(1 + exp(−y z)) respecto a w_i (i activo): −y σ(−y z)
    const gi = -y[t] * logistic(-y[t] * z);
    for (const i of act) {
      if (method === 'sgd') w[i] -= eta * gi;
      else {
        G[i] += gi * gi;
        w[i] -= (eta * gi) / (Math.sqrt(G[i]) + 1e-8);
      }
    }
    if ((t + 1) % every === 0 && W.length < bins) W.push(w.slice());
  }
  return { loss, W, every, final: w };
}

/** Pérdida media con los pesos verdaderos sobre el mismo flujo (la mejor que se puede esperar, salvo ruido de etiquetas). */
export function oracleLoss(data: SparseData): number[] {
  return data.idx.map((act, t) => logLoss(act.reduce((a, i) => a + data.wStar[i], 0), data.y[t]));
}

/** Media móvil con ventana w (centrada hacia atrás), para curvas de pérdida suaves. */
export function movingAvg(v: number[], w: number): number[] {
  const out: number[] = [];
  let s = 0;
  for (let i = 0; i < v.length; i++) {
    s += v[i];
    if (i >= w) s -= v[i - w];
    out.push(s / Math.min(i + 1, w));
  }
  return out;
}

/** Mejor η de una rejilla logarítmica según la pérdida acumulada de todo el flujo. */
export function bestEta(data: SparseData, method: 'sgd' | 'adagrad'): number {
  let best = 1;
  let bestL = Infinity;
  for (let k = -9; k <= 9; k++) {
    const eta = 0.3 * Math.pow(10, k / 6);
    const r = runSparse(data, method, eta, 1);
    const L = r.loss.reduce((a, b) => a + b, 0);
    if (L < bestL) {
      bestL = L;
      best = eta;
    }
  }
  return best;
}

export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/* ------------------------------------------------------------------ */
/* Regret en el cubo [−1, 1]^d con pérdidas lineales dispersas         */
/* ------------------------------------------------------------------ */

export interface RegretRun {
  T: number;
  /** regret acumulado R_t de GD online, de AdaGrad y número de rondas activas n_i(t) por coordenada al final */
  ogd: number[];
  ada: number[];
  counts: number[];
  /** Σ_i √n_i y √(d Σ_i n_i): las cantidades de las que dependen las cotas de AdaGrad y de GD online (salvo constantes) */
  sumSqrt: number;
  rootDSum: number;
}

/**
 * Pérdidas f_t(x) = g_t·x con g_{t,i} = ξ_{t,i} 1[rasgo i activo], P(activo) = min(1, 0.9 i^(−s)) y P(ξ = +1) = q.
 * GD online usa el paso η_t = etaO/√t, el mismo para todas las coordenadas (la versión que no necesita conocer T);
 * AdaGrad usa η = etaA y la métrica diagonal √(Σ g²) (sin ε; coordenada sin gradiente no se mueve). Con frecuencias
 * iguales los dos pasos coinciden salvo una constante, de modo que la única diferencia es la adaptación por coordenada.
 * Proyectar sobre el cubo en métrica diagonal es recortar coordenada a coordenada.
 */
export function regretRun(d: number, T: number, s: number, q: number, etaO: number, etaA: number, seed: number): RegretRun {
  const rng = makeRng(seed);
  const p = Array.from({ length: d }, (_, i) => Math.min(1, 0.9 * Math.pow(i + 1, -s)));
  const xo = new Array(d).fill(0);
  const xa = new Array(d).fill(0);
  const G = new Array(d).fill(0);
  const S2 = new Array(d).fill(0);
  const counts = new Array(d).fill(0);
  const ogd: number[] = [0];
  const ada: number[] = [0];
  let lo = 0;
  let la = 0;
  for (let t = 1; t <= T; t++) {
    const g = new Array(d).fill(0);
    for (let i = 0; i < d; i++) if (rng.uniform() < p[i]) g[i] = rng.uniform() < q ? 1 : -1;
    for (let i = 0; i < d; i++) {
      lo += g[i] * xo[i];
      la += g[i] * xa[i];
      G[i] += g[i];
      if (g[i] !== 0) {
        counts[i] += 1;
        S2[i] += 1;
      }
    }
    const best = G.reduce((a, v) => a + Math.abs(v), 0);
    ogd.push(lo + best);
    ada.push(la + best);
    for (let i = 0; i < d; i++) {
      xo[i] = clamp(xo[i] - (etaO / Math.sqrt(t)) * g[i], -1, 1);
      if (g[i] !== 0) xa[i] = clamp(xa[i] - (etaA * g[i]) / Math.sqrt(S2[i]), -1, 1);
    }
  }
  const sumSqrt = counts.reduce((a, n) => a + Math.sqrt(n), 0);
  const rootDSum = Math.sqrt(d * counts.reduce((a, n) => a + n, 0));
  return { T, ogd, ada, counts, sumSqrt, rootDSum };
}
