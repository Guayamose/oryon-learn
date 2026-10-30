/*
  Simulación del borde de estabilidad para m06-l24 (sin dependencias: se prueba también con node).
  MLP 6 → 16 → 16 → 16 → 1 con tanh, error cuadrático L = (1/2n) Σ (f(xᵢ) − yᵢ)², n = 128 entradas gaussianas y
  etiquetas ±1 aleatorias (un problema que obliga a la red a curvarse mucho: el afilamiento progresivo es fuerte).
  GD de lote completo; la nitidez λ_max(∇²L) se mide con iteración de la potencia sobre productos Hessiano-vector
  por diferencias centradas del gradiente, con arranque en caliente.
*/

export const DIMS = [6, 16, 16, 16, 1];
export const N_DATA = 128;

/** mulberry32 + Box-Muller: reproducible y sin dependencias. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const normal = () => {
    let u = 0;
    while (u === 0) u = next();
    const v = next();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };
  return { next, normal };
}

export interface Problem {
  X: Float64Array; // n × d por filas
  Y: Float64Array; // n
  p: number;
  // desplazamientos de cada capa en el vector de parámetros
  offW: number[];
  offB: number[];
}

export function makeProblem(seed = 3): Problem {
  const r = makeRng(seed);
  const d = DIMS[0];
  const X = new Float64Array(N_DATA * d);
  const Y = new Float64Array(N_DATA);
  for (let i = 0; i < N_DATA * d; i++) X[i] = r.normal();
  for (let i = 0; i < N_DATA; i++) Y[i] = r.next() < 0.5 ? -1 : 1;
  const offW: number[] = [];
  const offB: number[] = [];
  let p = 0;
  for (let l = 0; l < DIMS.length - 1; l++) {
    offW.push(p);
    p += DIMS[l] * DIMS[l + 1];
    offB.push(p);
    p += DIMS[l + 1];
  }
  return { X, Y, p, offW, offB };
}

/** Inicialización LeCun: W ~ N(0, 1/fan_in), b = 0. */
export function initParams(pr: Problem, seed = 0): Float64Array {
  const r = makeRng(seed);
  const th = new Float64Array(pr.p);
  for (let l = 0; l < DIMS.length - 1; l++) {
    const a = DIMS[l];
    const b = DIMS[l + 1];
    const s = 1 / Math.sqrt(a);
    for (let k = 0; k < a * b; k++) th[pr.offW[l] + k] = s * r.normal();
  }
  return th;
}

// búferes reutilizados (una sola simulación viva a la vez)
let acts: Float64Array[] = [];
let deltas: Float64Array[] = [];
function ensure() {
  if (acts.length) return;
  acts = DIMS.map((w) => new Float64Array(N_DATA * w));
  deltas = DIMS.map((w) => new Float64Array(N_DATA * w));
}

/** Pérdida y gradiente (en g) en theta. W de la capa l guardada como matriz a × b por filas (entrada × salida). */
export function lossGrad(pr: Problem, th: Float64Array, g: Float64Array): number {
  ensure();
  const n = N_DATA;
  const L = DIMS.length - 1;
  acts[0].set(pr.X);
  for (let l = 0; l < L; l++) {
    const a = DIMS[l];
    const b = DIMS[l + 1];
    const W = pr.offW[l];
    const B = pr.offB[l];
    const hin = acts[l];
    const hout = acts[l + 1];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < b; j++) {
        let s = th[B + j];
        for (let k = 0; k < a; k++) s += hin[i * a + k] * th[W + k * b + j];
        hout[i * b + j] = l < L - 1 ? Math.tanh(s) : s;
      }
    }
  }
  // salida y error
  const out = acts[L];
  let loss = 0;
  const dOut = deltas[L];
  for (let i = 0; i < n; i++) {
    const r = out[i] - pr.Y[i];
    loss += r * r;
    dOut[i] = r / n;
  }
  loss /= 2 * n;
  g.fill(0);
  for (let l = L - 1; l >= 0; l--) {
    const a = DIMS[l];
    const b = DIMS[l + 1];
    const W = pr.offW[l];
    const B = pr.offB[l];
    const hin = acts[l];
    const d = deltas[l + 1];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < b; j++) {
        const dij = d[i * b + j];
        if (dij === 0) continue;
        g[B + j] += dij;
        for (let k = 0; k < a; k++) g[W + k * b + j] += hin[i * a + k] * dij;
      }
    }
    if (l > 0) {
      const dprev = deltas[l];
      for (let i = 0; i < n; i++) {
        for (let k = 0; k < a; k++) {
          let s = 0;
          for (let j = 0; j < b; j++) s += d[i * b + j] * th[W + k * b + j];
          const h = hin[i * a + k];
          dprev[i * a + k] = s * (1 - h * h);
        }
      }
    }
  }
  return loss;
}

const EPS = 1e-3;

/** k iteraciones de la potencia con arranque en caliente; devuelve el cociente de Rayleigh y actualiza v (unitario). */
export function sharpness(pr: Problem, th: Float64Array, v: Float64Array, k: number): number {
  const p = pr.p;
  const tp = new Float64Array(p);
  const tm = new Float64Array(p);
  const gp = new Float64Array(p);
  const gm = new Float64Array(p);
  let lam = 0;
  for (let it = 0; it < k; it++) {
    for (let i = 0; i < p; i++) {
      tp[i] = th[i] + EPS * v[i];
      tm[i] = th[i] - EPS * v[i];
    }
    lossGrad(pr, tp, gp);
    lossGrad(pr, tm, gm);
    let dot = 0;
    let nn = 0;
    for (let i = 0; i < p; i++) {
      const hv = (gp[i] - gm[i]) / (2 * EPS);
      gp[i] = hv;
      dot += hv * v[i];
      nn += hv * hv;
    }
    lam = dot;
    const s = Math.sqrt(nn) || 1;
    for (let i = 0; i < p; i++) v[i] = gp[i] / s;
  }
  return lam;
}

export function randomUnit(p: number, seed: number): Float64Array {
  const r = makeRng(seed);
  const v = new Float64Array(p);
  let s = 0;
  for (let i = 0; i < p; i++) {
    v[i] = r.normal();
    s += v[i] * v[i];
  }
  s = Math.sqrt(s);
  for (let i = 0; i < p; i++) v[i] /= s;
  return v;
}
