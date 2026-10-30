/*
  Utilidades compartidas por los interactivos de m06-l19 (SGD en profundidad).
  Contiene: formato numérico, el paisaje no convexo separable de la cota de Ghadimi y Lan, el modelo cuadrático
  ruidoso con término cuártico (curvatura alta al principio) para los programas de tasa, y el problema de mínimos
  cuadrados en 2D con n sumandos para SGD, SVRG y SAGA. Todo se calcula ejecutando los métodos.
*/
import { rng } from '@/widgets/kit';

export type P2 = [number, number];

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

/** Notación compacta: decimales para valores moderados y mantisa·10ˣ para el resto, con signo menos tipográfico. */
export function sci(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return 'diverge';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(digits))).replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${String(Number(m.toPrecision(Math.max(1, digits - 1)))).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/** Submuestreo para gráficos: como mucho `max` puntos, conservando el primero y el último. */
export function thin(points: [number, number][], max = 260): [number, number][] {
  if (points.length <= max) return points;
  const out: [number, number][] = [];
  const step = (points.length - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(points[Math.round(i * step)]);
  return out;
}

/* ------------------------------------------------------------------ */
/* 1. Paisaje no convexo: f(x, y) = φ(x) + φ(y), φ(u) = a u²/2 + b (1 − cos ωu) */
/* ------------------------------------------------------------------ */

export const NC = { a: 0.2, b: 1, w: 2 };
/** constante de suavidad: |φ''| ≤ a + b ω² */
export const NC_L = NC.a + NC.b * NC.w * NC.w;
const phi = (u: number) => (NC.a * u * u) / 2 + NC.b * (1 - Math.cos(NC.w * u));
const dphi = (u: number) => NC.a * u + NC.b * NC.w * Math.sin(NC.w * u);
export const ncF = (x: number, y: number) => phi(x) + phi(y);
export const ncGrad = (x: number, y: number): P2 => [dphi(x), dphi(y)];
export const NC_X0: P2 = [4.5, -3.8];
export const NC_DELTA = ncF(NC_X0[0], NC_X0[1]); // f* = 0 en el origen
/** mínimos locales de φ (de la ecuación a u + b ω sin ωu = 0 con φ'' > 0) */
export const NC_MINS_1D = [-8.8785, -5.9637, -2.9898, 0, 2.9898, 5.9637, 8.8785];

export interface NcRun {
  /** promedio sobre ejecuciones de (1/T) Σ_{k<T} ‖∇f(x_k)‖², para T = 1..K */
  avg: Float64Array;
  /** E‖∇f(x_k)‖² instantáneo (promedio sobre ejecuciones) */
  inst: Float64Array;
  /** trayectorias de las primeras ejecuciones, submuestreadas */
  paths: P2[][];
  /** punto final de cada ejecución */
  finals: P2[];
  /** fracción de ejecuciones que terminan en la cuenca del mínimo global */
  globalFrac: number;
}

/** SGD con ruido gaussiano isótropo, E‖ξ‖² = σ², sobre el paisaje separable. */
export function runNonconvex(eta: number, sigma: number, K: number, R: number, seed: number, decay: boolean, nPaths = 6): NcRun {
  const g = rng(seed);
  const avg = new Float64Array(K);
  const inst = new Float64Array(K);
  const paths: P2[][] = [];
  const finals: P2[] = [];
  const s = sigma / Math.SQRT2;
  const every = Math.max(1, Math.floor(K / 300));
  let inGlobal = 0;
  for (let r = 0; r < R; r++) {
    let x = NC_X0[0];
    let y = NC_X0[1];
    let acc = 0;
    const path: P2[] = [[x, y]];
    for (let k = 0; k < K; k++) {
      const gx = dphi(x);
      const gy = dphi(y);
      const n2 = gx * gx + gy * gy;
      acc += n2;
      inst[k] += n2 / R;
      avg[k] += acc / (k + 1) / R;
      const et = decay ? eta / Math.sqrt(1 + k / 50) : eta;
      x -= et * (gx + s * g.normal());
      y -= et * (gy + s * g.normal());
      if (r < nPaths && (k + 1) % every === 0) path.push([x, y]);
    }
    if (r < nPaths) paths.push(path);
    finals.push([x, y]);
    // cuenca del global: |u| < 1.6539 (el primer máximo de φ) en las dos coordenadas
    if (Math.abs(x) < 1.6539 && Math.abs(y) < 1.6539) inGlobal++;
  }
  return { avg, inst, paths, finals, globalFrac: inGlobal / R };
}

/* ------------------------------------------------------------------ */
/* 2. Programas de tasa sobre una cuadrática ruidosa con término cuártico */
/* ------------------------------------------------------------------ */

export type SchedKind = 'const' | 'step' | 'inv' | 'cos' | 'wsd';
export interface SchedParams {
  kind: SchedKind;
  etaMax: number;
  /** fracción de T dedicada al warmup lineal */
  warm: number;
  /** fracción final de T dedicada al decaimiento lineal de WSD */
  cool: number;
  /** horizonte para el que se calculó el coseno, en múltiplos de T */
  horizon: number;
  /** η mínimo como fracción de η máximo */
  minFrac: number;
}

/** η_k del programa, para k = 0..T−1. */
export function lrAt(k: number, T: number, p: SchedParams): number {
  const W = Math.round(p.warm * T);
  const emin = p.minFrac * p.etaMax;
  if (W > 0 && k < W) return (p.etaMax * (k + 1)) / W;
  const j = k - W; // pasos desde el final del warmup
  switch (p.kind) {
    case 'const':
      return p.etaMax;
    case 'step':
      // ÷10 al 50 % y al 75 % del entrenamiento, como en ResNet
      return p.etaMax * (k < 0.5 * T ? 1 : k < 0.75 * T ? 0.1 : 0.01);
    case 'inv':
      return p.etaMax / (1 + (10 * j) / T);
    case 'cos': {
      const H = Math.max(1, p.horizon * T - W);
      const pr = Math.min(1, j / H);
      return emin + (p.etaMax - emin) * 0.5 * (1 + Math.cos(Math.PI * pr));
    }
    case 'wsd': {
      const D = Math.max(1, Math.round(p.cool * T));
      if (k < T - D) return p.etaMax;
      return p.etaMax + ((emin - p.etaMax) * (k - (T - D) + 1)) / D;
    }
  }
}

export function schedule(T: number, p: SchedParams): Float64Array {
  const lr = new Float64Array(T);
  for (let k = 0; k < T; k++) lr[k] = lrAt(k, T, p);
  return lr;
}

/** Modelo: f(x) = Σ_i h_i (x_i²/2 + q x_i⁴/4), h_i = i^(−p), ruido de varianza s² h_i en cada coordenada. */
export const NQM = { d: 100, p: 1.5, q: 1 / 3, s: 0.25, x0: 3, T: 1000, R: 6 };
export const NQM_H = Float64Array.from({ length: NQM.d }, (_, i) => Math.pow(i + 1, -NQM.p));
/** curvatura máxima en el punto inicial: h_1 (1 + 3 q x0²) */
export const NQM_HMAX0 = NQM_H[0] * (1 + 3 * NQM.q * NQM.x0 * NQM.x0);

const nqmLoss = (x: Float64Array, o: number) => {
  let L = 0;
  for (let i = 0; i < NQM.d; i++) {
    const v = x[o + i];
    const v2 = v * v;
    L += NQM_H[i] * (v2 / 2 + (NQM.q * v2 * v2) / 4);
  }
  return L;
};

/** Ruido común a todos los programas (números aleatorios comunes): comparación justa. */
export function nqmNoise(seed: number): Float32Array {
  const g = rng(seed);
  const z = new Float32Array(NQM.R * NQM.T * NQM.d);
  for (let i = 0; i < z.length; i++) z[i] = g.normal();
  return z;
}

export interface NqmRun {
  /** pérdida media sobre las R ejecuciones en k = 0..T (NaN tras divergir) */
  mean: Float64Array;
  /** una sola ejecución, para ver el ruido */
  one: Float64Array;
  /** paso en el que alguna ejecución diverge, o −1 */
  divergedAt: number;
}

export function runNqm(lr: Float64Array, noise: Float32Array): NqmRun {
  const { d, R, T, q, s, x0 } = NQM;
  const x = new Float64Array(R * d).fill(x0);
  const sq = NQM_H.map((h) => s * Math.sqrt(h));
  const mean = new Float64Array(T + 1);
  const one = new Float64Array(T + 1);
  let divergedAt = -1;
  const L0 = nqmLoss(x, 0);
  mean[0] = L0;
  one[0] = L0;
  for (let k = 0; k < T; k++) {
    const eta = lr[k];
    let m = 0;
    let bad = false;
    for (let r = 0; r < R; r++) {
      const o = r * d;
      const zo = (r * T + k) * d;
      for (let i = 0; i < d; i++) {
        const v = x[o + i];
        const gr = NQM_H[i] * (v + q * v * v * v) + sq[i] * noise[zo + i];
        const nv = v - eta * gr;
        x[o + i] = nv;
        if (!(Math.abs(nv) < 1e4)) bad = true;
      }
      const L = nqmLoss(x, o);
      m += L / R;
      if (r === 0) one[k + 1] = L;
    }
    if (bad) {
      divergedAt = k + 1;
      for (let j = k + 1; j <= T; j++) {
        mean[j] = NaN;
        one[j] = NaN;
      }
      break;
    }
    mean[k + 1] = m;
  }
  return { mean, one, divergedAt };
}

/** Pérdida estacionaria de la parte cuadrática con paso η fijo: Σ_i η s² h_i / (2 (2 − η h_i)). */
export function noiseFloor(eta: number): number {
  let L = 0;
  for (let i = 0; i < NQM.d; i++) {
    const h = NQM_H[i];
    if (eta * h >= 2) return Infinity;
    L += (eta * NQM.s * NQM.s * h) / (2 * (2 - eta * h));
  }
  return L;
}

/* ------------------------------------------------------------------ */
/* 3. Suma finita en 2D: f(x) = (1/n) Σ ½(a_iᵀx − b_i)² + (λ/2)‖x‖²     */
/* ------------------------------------------------------------------ */

export const VR_N = 40;
export const VR_LAMBDA = 0.1;

function buildVR() {
  const g = rng(3);
  const A: P2[] = [];
  const b: number[] = [];
  for (let i = 0; i < VR_N; i++) {
    const z1 = g.normal();
    const z2 = g.normal();
    // a_i = M z, con M = [[1.6, 0.5], [0, 0.6]]ᵀ aplicado como en el prototipo
    const a: P2 = [1.6 * z1 + 0.5 * z2, 0.6 * z2];
    A.push(a);
    b.push(a[0] * 1.0 + a[1] * -0.5 + 0.6 * g.normal());
  }
  // H = (1/n) Σ a aᵀ + λ I, c = (1/n) Σ b a
  let h11 = 0;
  let h12 = 0;
  let h22 = 0;
  let c1 = 0;
  let c2 = 0;
  let Lmax = 0;
  for (let i = 0; i < VR_N; i++) {
    const [p, q] = A[i];
    h11 += (p * p) / VR_N;
    h12 += (p * q) / VR_N;
    h22 += (q * q) / VR_N;
    c1 += (b[i] * p) / VR_N;
    c2 += (b[i] * q) / VR_N;
    Lmax = Math.max(Lmax, p * p + q * q + VR_LAMBDA);
  }
  h11 += VR_LAMBDA;
  h22 += VR_LAMBDA;
  const det = h11 * h22 - h12 * h12;
  const xs: P2 = [(h22 * c1 - h12 * c2) / det, (h11 * c2 - h12 * c1) / det];
  const tr = h11 + h22;
  const disc = Math.sqrt(Math.max(0, (tr * tr) / 4 - det));
  const mu = tr / 2 - disc;
  const Lf = tr / 2 + disc;
  return { A, b, H: [h11, h12, h22] as [number, number, number], c: [c1, c2] as P2, xs, mu, Lf, Lmax };
}

export const VR = buildVR();

export const vrGradI = (x: P2, i: number): P2 => {
  const [p, q] = VR.A[i];
  const r = p * x[0] + q * x[1] - VR.b[i];
  return [r * p + VR_LAMBDA * x[0], r * q + VR_LAMBDA * x[1]];
};
export const vrGrad = (x: P2): P2 => {
  const [h11, h12, h22] = VR.H;
  return [h11 * x[0] + h12 * x[1] - VR.c[0], h12 * x[0] + h22 * x[1] - VR.c[1]];
};
/** f(x) − f* = ½ (x − x*)ᵀ H (x − x*) */
export const vrGap = (x: P2) => {
  const [h11, h12, h22] = VR.H;
  const u = x[0] - VR.xs[0];
  const v = x[1] - VR.xs[1];
  return 0.5 * (h11 * u * u + 2 * h12 * u * v + h22 * v * v);
};
export const dist2 = (x: P2, y: P2) => (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2;

export const VR_X0: P2 = [-2.5, 2.0];

export interface VrFrame {
  /** gradientes evaluados (contando el gradiente completo como n) */
  evals: number;
  /** iteraciones (actualizaciones de x) */
  iters: number;
  x: P2;
}
export interface VrTrace {
  frames: VrFrame[];
  /** SVRG: punto de referencia x̃ y su gradiente completo en cada fotograma */
  snap?: P2[];
  /** SAGA: tabla de gradientes guardados en cada fotograma */
  table?: P2[][];
}

/**
 * Ejecuta SGD, SVRG (gradiente completo cada m pasos, m = mFrac·n) o SAGA con el mismo paso η y la misma
 * sucesión de índices, y guarda el estado cada `stride` evaluaciones de gradiente hasta un presupuesto E.
 */
export function runVR(method: 'sgd' | 'svrg' | 'saga' | 'gd', eta: number, mFrac: number, E: number, stride: number, seed: number): VrTrace {
  const g = rng(seed);
  const n = VR_N;
  const frames: VrFrame[] = [];
  const snaps: P2[] = [];
  const tables: P2[][] = [];
  let x: P2 = [VR_X0[0], VR_X0[1]];
  let evals = 0;
  let iters = 0;
  let xt: P2 = [x[0], x[1]];
  let table: P2[] = [];
  let avg: P2 = [0, 0];
  let nextMark = 0;
  const record = () => {
    while (evals >= nextMark && nextMark <= E) {
      frames.push({ evals: nextMark, iters, x: [x[0], x[1]] });
      if (method === 'svrg') snaps.push([xt[0], xt[1]]);
      if (method === 'saga') tables.push(table.map((t) => [t[0], t[1]] as P2));
      nextMark += stride;
    }
  };
  const m = Math.max(1, Math.round(mFrac * n));
  if (method === 'saga') {
    table = Array.from({ length: n }, () => [0, 0] as P2);
  }
  record();
  if (method === 'saga') {
    // inicialización: la tabla con los gradientes en x0 (cuesta n evaluaciones)
    for (let i = 0; i < n; i++) table[i] = vrGradI(x, i);
    avg = vrGrad(x);
    evals += n;
    record();
  }
  let muT: P2 = [0, 0];
  let inner = m; // fuerza un gradiente completo al empezar
  while (evals < E) {
    if (method === 'gd') {
      const gr = vrGrad(x);
      x = [x[0] - eta * gr[0], x[1] - eta * gr[1]];
      evals += n;
      iters++;
    } else if (method === 'sgd') {
      const i = Math.floor(g.uniform() * n);
      const gi = vrGradI(x, i);
      x = [x[0] - eta * gi[0], x[1] - eta * gi[1]];
      evals += 1;
      iters++;
    } else if (method === 'svrg') {
      if (inner >= m) {
        xt = [x[0], x[1]];
        muT = vrGrad(xt);
        evals += n;
        inner = 0;
        record();
        continue;
      }
      const i = Math.floor(g.uniform() * n);
      const a = vrGradI(x, i);
      const c = vrGradI(xt, i);
      x = [x[0] - eta * (a[0] - c[0] + muT[0]), x[1] - eta * (a[1] - c[1] + muT[1])];
      evals += 2;
      iters++;
      inner++;
    } else {
      const j = Math.floor(g.uniform() * n);
      const gj = vrGradI(x, j);
      const old = table[j];
      x = [x[0] - eta * (gj[0] - old[0] + avg[0]), x[1] - eta * (gj[1] - old[1] + avg[1])];
      avg = [avg[0] + (gj[0] - old[0]) / n, avg[1] + (gj[1] - old[1]) / n];
      table[j] = gj;
      evals += 1;
      iters++;
    }
    record();
  }
  return { frames, snap: method === 'svrg' ? snaps : undefined, table: method === 'saga' ? tables : undefined };
}

/** Nube de los n valores posibles del estimador en x (uno por índice) y su varianza exacta. */
export function cloud(method: 'sgd' | 'svrg' | 'saga', x: P2, xt?: P2, table?: P2[]): { pts: P2[]; mean: P2; variance: number } {
  const n = VR_N;
  const pts: P2[] = [];
  let mu: P2 = [0, 0];
  let tavg: P2 = [0, 0];
  if (method === 'svrg' && xt) mu = vrGrad(xt);
  if (method === 'saga' && table) {
    for (const t of table) tavg = [tavg[0] + t[0] / n, tavg[1] + t[1] / n];
  }
  for (let i = 0; i < n; i++) {
    const a = vrGradI(x, i);
    if (method === 'sgd') pts.push(a);
    else if (method === 'svrg') {
      const c = vrGradI(xt!, i);
      pts.push([a[0] - c[0] + mu[0], a[1] - c[1] + mu[1]]);
    } else {
      const c = table![i];
      pts.push([a[0] - c[0] + tavg[0], a[1] - c[1] + tavg[1]]);
    }
  }
  const mean = vrGrad(x);
  let v = 0;
  for (const p of pts) v += dist2(p, mean) / n;
  return { pts, mean, variance: v };
}
