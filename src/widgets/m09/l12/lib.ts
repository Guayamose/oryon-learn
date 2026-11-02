/*
  Utilidades de m09-l12 (EDOs): aritmética compleja para las funciones de estabilidad, los integradores
  que usan los interactivos (Euler, RK4, leapfrog, Dormand-Prince 5(4) adaptativo, BDF2 de paso variable)
  y los problemas de prueba (Kepler, Van der Pol, Lorenz). Todo es un modelo explícito: los widgets
  calculan en vivo con estas funciones, que reproducen los algoritmos de las celdas de la lección.
*/
import { createElement, useEffect, useState, type ReactNode } from 'react';
import { usePlot, r2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Números complejos                                                    */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];
export const cadd = (a: Cx, b: Cx): Cx => [a[0] + b[0], a[1] + b[1]];
export const csub = (a: Cx, b: Cx): Cx => [a[0] - b[0], a[1] - b[1]];
export const cmul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
export const cdiv = (a: Cx, b: Cx): Cx => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
export const cabs = (a: Cx) => Math.hypot(a[0], a[1]);
/** polinomio con coeficientes reales c[0] + c[1] z + ... en z complejo (Horner) */
export function cpoly(c: number[], z: Cx): Cx {
  let acc: Cx = [c[c.length - 1], 0];
  for (let i = c.length - 2; i >= 0; i--) acc = cadd(cmul(acc, z), [c[i], 0]);
  return acc;
}

/* ------------------------------------------------------------------ */
/* Funciones de estabilidad R(z), z = h λ                              */
/* ------------------------------------------------------------------ */

export type StabKey = 'euler' | 'rk4' | 'dp5' | 'ieuler' | 'trap' | 'radau';
export interface StabMethod {
  key: StabKey;
  label: string;
  short: string;
  color: string;
  implicit: boolean;
  /** numerador y denominador de R(z) = P(z) / Q(z) */
  num: number[];
  den: number[];
}
export const STAB: StabMethod[] = [
  { key: 'euler', label: 'Euler explícito', short: 'Euler', color: 'var(--viz-8)', implicit: false, num: [1, 1], den: [1] },
  { key: 'rk4', label: 'RK4', short: 'RK4', color: 'var(--viz-1)', implicit: false, num: [1, 1, 1 / 2, 1 / 6, 1 / 24], den: [1] },
  // Dormand-Prince 5: R(z) = Σ_{k≤5} z^k/k! + z^6/600 (se comprueba en una celda de la lección)
  { key: 'dp5', label: 'Dormand-Prince 5', short: 'DP5', color: 'var(--viz-6)', implicit: false, num: [1, 1, 1 / 2, 1 / 6, 1 / 24, 1 / 120, 1 / 600], den: [1] },
  { key: 'ieuler', label: 'Euler implícito', short: 'Euler impl.', color: 'var(--viz-3)', implicit: true, num: [1], den: [1, -1] },
  { key: 'trap', label: 'Trapecio', short: 'Trapecio', color: 'var(--viz-2)', implicit: true, num: [1, 1 / 2], den: [1, -1 / 2] },
  // Radau IIA de 3 etapas: aproximante de Padé (2, 3) de e^z
  { key: 'radau', label: 'Radau IIA (orden 5)', short: 'Radau', color: 'var(--viz-7)', implicit: true, num: [1, 2 / 5, 1 / 20], den: [1, -3 / 5, 3 / 20, -1 / 60] },
];
export const stabR = (m: StabMethod, z: Cx): Cx => cdiv(cpoly(m.num, z), cpoly(m.den, z));

/* ------------------------------------------------------------------ */
/* Kepler: integradores de paso fijo con registro de energía           */
/* ------------------------------------------------------------------ */

export type State4 = [number, number, number, number];
export const keplerEnergy = (s: State4) => 0.5 * (s[2] * s[2] + s[3] * s[3]) - 1 / Math.hypot(s[0], s[1]);
/** órbita con semieje 1 y μ = 1 que empieza en el perihelio: periodo 2π */
export const keplerInit = (e: number): State4 => [1 - e, 0, 0, Math.sqrt((1 + e) / (1 - e))];

export type FixedKey = 'euler' | 'rk4' | 'leapfrog';
export interface FixedRun {
  /** estado completo en cada fotograma (nFrames + 1 instantes equiespaciados) */
  frames: State4[];
  /** error relativo de energía |ΔE / E0|: máximo en cada ventana, frente al tiempo en vueltas */
  energy: [number, number][];
  /** error relativo con signo al final (o al escapar) */
  finalRel: number;
  /** evaluaciones de la fuerza */
  evals: number;
  /** vuelta en la que la energía se hace ≥ 0 (la órbita se abre), o null */
  escapedAt: number | null;
}

/** un paso del método indicado; acc es la aceleración en el estado actual (leapfrog la reutiliza) */
function keplerStep(method: FixedKey, s: State4, h: number, acc: [number, number]): { s: State4; acc: [number, number]; evals: number } {
  const [x, y, vx, vy] = s;
  const f = (px: number, py: number): [number, number] => {
    const rr = Math.hypot(px, py);
    const k = 1 / (rr * rr * rr);
    return [-px * k, -py * k];
  };
  if (method === 'euler') {
    const a = acc;
    const ns: State4 = [x + h * vx, y + h * vy, vx + h * a[0], vy + h * a[1]];
    return { s: ns, acc: f(ns[0], ns[1]), evals: 1 };
  }
  if (method === 'leapfrog') {
    const ux = vx + 0.5 * h * acc[0];
    const uy = vy + 0.5 * h * acc[1];
    const nx = x + h * ux;
    const ny = y + h * uy;
    const a = f(nx, ny);
    return { s: [nx, ny, ux + 0.5 * h * a[0], uy + 0.5 * h * a[1]], acc: a, evals: 1 };
  }
  const a1 = acc;
  const x2 = x + 0.5 * h * vx, y2 = y + 0.5 * h * vy, u2 = vx + 0.5 * h * a1[0], w2 = vy + 0.5 * h * a1[1];
  const a2 = f(x2, y2);
  const x3 = x + 0.5 * h * u2, y3 = y + 0.5 * h * w2, u3 = vx + 0.5 * h * a2[0], w3 = vy + 0.5 * h * a2[1];
  const a3 = f(x3, y3);
  const x4 = x + h * u3, y4 = y + h * w3, u4 = vx + h * a3[0], w4 = vy + h * a3[1];
  const a4 = f(x4, y4);
  const ns: State4 = [
    x + (h / 6) * (vx + 2 * u2 + 2 * u3 + u4),
    y + (h / 6) * (vy + 2 * w2 + 2 * w3 + w4),
    vx + (h / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]),
    vy + (h / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]),
  ];
  // la aceleración del nuevo estado es la k1 del paso siguiente: no se cuenta aquí
  return { s: ns, acc: f(ns[0], ns[1]), evals: 4 };
}

const keplerAcc = (s: State4): [number, number] => {
  const r = Math.hypot(s[0], s[1]);
  return [-s[0] / (r * r * r), -s[1] / (r * r * r)];
};

/**
 * Integra n pasos de tamaño h desde el perihelio de la órbita de excentricidad e. Guarda el estado en
 * nFrames + 1 instantes y unas 400 muestras del error relativo de energía (el máximo de cada ventana,
 * para no perder las oscilaciones de leapfrog).
 */
export function integrateKepler(method: FixedKey, e: number, h: number, n: number, nFrames = 200): FixedRun {
  let s = keplerInit(e);
  let acc = keplerAcc(s);
  const E0 = keplerEnergy(s);
  const T = 2 * Math.PI;
  const enEvery = Math.max(1, Math.floor(n / 400));
  const frames: State4[] = [s];
  const energy: [number, number][] = [];
  let nextFrame = 1;
  let winMax = 0;
  let evals = 0;
  let escapedAt: number | null = null;
  let rel = 0;
  for (let i = 1; i <= n; i++) {
    const r = keplerStep(method, s, h, acc);
    s = r.s;
    acc = r.acc;
    evals += r.evals;
    rel = (keplerEnergy(s) - E0) / Math.abs(E0);
    if (escapedAt === null && (!Number.isFinite(rel) || rel >= 1)) {
      escapedAt = (i * h) / T;
      energy.push([(i * h) / T, 1]);
      break;
    }
    winMax = Math.max(winMax, Math.abs(rel));
    if (i % enEvery === 0 || i === n) {
      energy.push([(i * h) / T, Math.max(winMax, 1e-17)]);
      winMax = 0;
    }
    while (nextFrame <= nFrames && i >= Math.round((nextFrame * n) / nFrames)) {
      frames.push(s);
      nextFrame++;
    }
  }
  // si escapa, los fotogramas restantes repiten el último estado
  while (frames.length < nFrames + 1) frames.push(s);
  return { frames, energy, finalRel: rel, evals, escapedAt };
}

/** una vuelta (o el tiempo indicado) desde el estado s con el mismo método y paso, para dibujarla */
export function keplerOrbitFrom(method: FixedKey, s0: State4, h: number, duration = 2 * Math.PI, maxPts = 900): [number, number][] {
  const n = Math.max(1, Math.round(duration / h));
  const every = Math.max(1, Math.ceil(n / maxPts));
  let s = s0;
  let acc = keplerAcc(s);
  const out: [number, number][] = [[s[0], s[1]]];
  for (let i = 1; i <= n; i++) {
    const r = keplerStep(method, s, h, acc);
    s = r.s;
    acc = r.acc;
    if (!Number.isFinite(s[0]) || Math.hypot(s[0], s[1]) > 50) break;
    if (i % every === 0 || i === n) out.push([s[0], s[1]]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Dormand-Prince 5(4) adaptativo (el mismo algoritmo que RK45 de scipy) */
/* ------------------------------------------------------------------ */

const DP_A = [
  [],
  [1 / 5],
  [3 / 40, 9 / 40],
  [44 / 45, -56 / 15, 32 / 9],
  [19372 / 6561, -25360 / 2187, 64448 / 6561, -212 / 729],
  [9017 / 3168, -355 / 33, 46732 / 5247, 49 / 176, -5103 / 18656],
  [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84],
];
const DP_C = [0, 1 / 5, 3 / 10, 4 / 5, 8 / 9, 1, 1];
const DP_B = [35 / 384, 0, 500 / 1113, 125 / 192, -2187 / 6784, 11 / 84, 0];
/** b − b̂: diferencia entre la solución de orden 5 y la de orden 4 */
const DP_E = [71 / 57600, 0, -71 / 16695, 71 / 1920, -17253 / 339200, 22 / 525, -1 / 40];

export type RHS = (t: number, y: number[]) => number[];

export interface AdaptiveStep {
  t: number;
  h: number;
  y: number[];
  /** norma del error estimado (≤ 1 si se acepta) */
  err: number;
}
export interface AdaptiveRun {
  /** pasos aceptados: t y y al final del paso, h el tamaño del paso */
  accepted: AdaptiveStep[];
  /** intentos rechazados: t al inicio del paso, y el punto de llegada propuesto */
  rejected: AdaptiveStep[];
  nfev: number;
  /** tiempo alcanzado (puede ser < T si se agota el presupuesto) */
  tEnd: number;
  finished: boolean;
}

const rms = (v: number[]) => {
  let s = 0;
  for (const x of v) s += x * x;
  return Math.sqrt(s / v.length);
};

/** paso inicial de Hairer, Nørsett y Wanner (el que usa scipy) */
function initialStep(f: RHS, t0: number, y0: number[], f0: number[], rtol: number, atol: number, order: number): [number, number] {
  const sc = y0.map((v) => atol + rtol * Math.abs(v));
  const d0 = rms(y0.map((v, i) => v / sc[i]));
  const d1 = rms(f0.map((v, i) => v / sc[i]));
  const h0 = d0 < 1e-5 || d1 < 1e-5 ? 1e-6 : (0.01 * d0) / d1;
  const y1 = y0.map((v, i) => v + h0 * f0[i]);
  const f1 = f(t0 + h0, y1);
  const d2 = rms(f1.map((v, i) => (v - f0[i]) / sc[i])) / h0;
  const h1 = d1 <= 1e-15 && d2 <= 1e-15 ? Math.max(1e-6, h0 * 1e-3) : (0.01 / Math.max(d1, d2)) ** (1 / (order + 1));
  return [Math.min(100 * h0, h1), 1];
}

export function dopri5(f: RHS, t0: number, y0: number[], T: number, rtol: number, atol: number, maxSteps = 200000): AdaptiveRun {
  let t = t0;
  let y = y0.slice();
  let k1 = f(t, y);
  let nfev = 1;
  const [hInit, extra] = initialStep(f, t, y, k1, rtol, atol, 4);
  let h = hInit;
  nfev += extra;
  const accepted: AdaptiveStep[] = [];
  const rejected: AdaptiveStep[] = [];
  const n = y.length;
  // como en scipy: tras un rechazo, el paso aceptado siguiente no puede alargar h
  let afterReject = false;
  while (t < T && accepted.length < maxSteps) {
    if (t + h > T) h = T - t;
    const K: number[][] = [k1];
    for (let s = 1; s < 7; s++) {
      const ys = new Array(n);
      for (let i = 0; i < n; i++) {
        let acc = y[i];
        for (let j = 0; j < s; j++) acc += h * DP_A[s][j] * K[j][i];
        ys[i] = acc;
      }
      K.push(f(t + DP_C[s] * h, ys));
    }
    nfev += 6;
    const yNew = new Array(n);
    const err = new Array(n);
    for (let i = 0; i < n; i++) {
      let a = y[i];
      let e = 0;
      for (let j = 0; j < 7; j++) {
        a += h * DP_B[j] * K[j][i];
        e += h * DP_E[j] * K[j][i];
      }
      yNew[i] = a;
      err[i] = e / (atol + rtol * Math.max(Math.abs(y[i]), Math.abs(a)));
    }
    const en = rms(err);
    const fac = en === 0 ? 10 : 0.9 * en ** (-1 / 5);
    if (en <= 1 && Number.isFinite(en)) {
      t += h;
      accepted.push({ t, h, y: yNew, err: en });
      y = yNew;
      k1 = K[6];
      h *= Math.min(afterReject ? 1 : 10, Math.max(0.2, fac));
      afterReject = false;
    } else {
      rejected.push({ t, h, y: yNew, err: en });
      h *= Math.max(0.2, Number.isFinite(fac) ? fac : 0.2);
      afterReject = true;
      if (h < 1e-14 * Math.max(1, Math.abs(t))) break;
    }
  }
  return { accepted, rejected, nfev, tEnd: t, finished: t >= T };
}

/* ------------------------------------------------------------------ */
/* Van der Pol y BDF2 de paso variable                                  */
/* ------------------------------------------------------------------ */

export const vdpRHS = (mu: number): RHS => (_t, y) => [y[1], mu * (1 - y[0] * y[0]) * y[1] - y[0]];
export const vdpJac = (mu: number, y: number[]): [[number, number], [number, number]] => [
  [0, 1],
  [-2 * mu * y[0] * y[1] - 1, mu * (1 - y[0] * y[0])],
];

export interface ImplicitRun {
  accepted: AdaptiveStep[];
  rejected: number;
  nfev: number;
  /** factorizaciones (sistemas 2×2 de Newton) */
  nlu: number;
  tEnd: number;
}

/**
 * BDF2 de paso variable con Newton completo (sistema 2×2) en cada paso.
 * Fórmula con ω = h_n / h_{n−1}:  y_{n+1} − (1+ω)²/(1+2ω) y_n + ω²/(1+2ω) y_{n−1} = h (1+ω)/(1+2ω) f(y_{n+1}).
 * Error local por el método de Milne: (2/11)(y_corrector − y_predictor), con el predictor cuadrático que
 * extrapola los tres últimos puntos. El primer paso es Euler implícito (constante 1/2).
 */
export function bdf2(mu: number, y0: number[], T: number, rtol: number, atol: number, h0 = 1e-4, maxSteps = 100000): ImplicitRun {
  const f = vdpRHS(mu);
  let t = 0;
  let y = y0.slice();
  let h = h0;
  let nfev = 0;
  let nlu = 0;
  let rejected = 0;
  const hist: { t: number; y: number[] }[] = [{ t, y: y.slice() }];
  const accepted: AdaptiveStep[] = [];
  while (t < T && accepted.length < maxSteps) {
    if (t + h > T) h = T - t;
    const tn = t + h;
    let yp: number[];
    let rhs: number[];
    let gam: number;
    let cErr: number;
    let p: number;
    if (hist.length === 1) {
      const f0 = f(t, y);
      nfev++;
      yp = [y[0] + h * f0[0], y[1] + h * f0[1]];
      rhs = y.slice();
      gam = 1;
      cErr = 0.5;
      p = 1;
    } else {
      const a = hist[hist.length - 2];
      const c = hist[hist.length - 1];
      const w = h / (c.t - a.t);
      const a1 = (1 + w) ** 2 / (1 + 2 * w);
      const a2 = (w * w) / (1 + 2 * w);
      gam = (1 + w) / (1 + 2 * w);
      rhs = [a1 * c.y[0] - a2 * a.y[0], a1 * c.y[1] - a2 * a.y[1]];
      if (hist.length >= 3) {
        const b = hist[hist.length - 3];
        const L0 = ((tn - a.t) * (tn - c.t)) / ((b.t - a.t) * (b.t - c.t));
        const L1 = ((tn - b.t) * (tn - c.t)) / ((a.t - b.t) * (a.t - c.t));
        const L2 = ((tn - b.t) * (tn - a.t)) / ((c.t - b.t) * (c.t - a.t));
        yp = [L0 * b.y[0] + L1 * a.y[0] + L2 * c.y[0], L0 * b.y[1] + L1 * a.y[1] + L2 * c.y[1]];
      } else {
        const s = (tn - c.t) / (c.t - a.t);
        yp = [c.y[0] + s * (c.y[0] - a.y[0]), c.y[1] + s * (c.y[1] - a.y[1])];
      }
      cErr = 2 / 11;
      p = 2;
    }
    // Newton sobre G(z) = z − rhs − h γ f(z)
    const z = yp.slice();
    let ok = false;
    for (let it = 0; it < 8; it++) {
      const F = f(tn, z);
      nfev++;
      const G0 = z[0] - rhs[0] - h * gam * F[0];
      const G1 = z[1] - rhs[1] - h * gam * F[1];
      const J = vdpJac(mu, z);
      const m00 = 1 - h * gam * J[0][0], m01 = -h * gam * J[0][1], m10 = -h * gam * J[1][0], m11 = 1 - h * gam * J[1][1];
      const det = m00 * m11 - m01 * m10;
      nlu++;
      const d0 = (-G0 * m11 + G1 * m01) / det;
      const d1 = (-G1 * m00 + G0 * m10) / det;
      z[0] += d0;
      z[1] += d1;
      const dn = Math.hypot(d0 / (atol + rtol * Math.abs(z[0])), d1 / (atol + rtol * Math.abs(z[1]))) / Math.SQRT2;
      if (!Number.isFinite(dn)) break;
      if (dn < 1e-3) {
        ok = true;
        break;
      }
    }
    if (!ok) {
      h *= 0.25;
      rejected++;
      continue;
    }
    const e0 = (cErr * (z[0] - yp[0])) / (atol + rtol * Math.max(Math.abs(y[0]), Math.abs(z[0])));
    const e1 = (cErr * (z[1] - yp[1])) / (atol + rtol * Math.max(Math.abs(y[1]), Math.abs(z[1])));
    const en = Math.hypot(e0, e1) / Math.SQRT2;
    const fac = en === 0 ? 5 : 0.9 * en ** (-1 / (p + 1));
    if (en <= 1) {
      t = tn;
      y = z.slice();
      accepted.push({ t, h, y: y.slice(), err: en });
      hist.push({ t, y: y.slice() });
      if (hist.length > 3) hist.shift();
      h *= Math.min(5, Math.max(0.2, fac));
    } else {
      rejected++;
      h *= Math.max(0.2, fac);
    }
  }
  return { accepted, rejected, nfev, nlu, tEnd: t };
}

/** semieje de la región de estabilidad de DP5 en la dirección de arg(w): |R(r e^{iθ})| = 1 (bisección) */
export function dp5Radius(theta: number): number {
  const m = STAB[2];
  const g = (r: number) => cabs(stabR(m, [r * Math.cos(theta), r * Math.sin(theta)])) - 1;
  let lo = 1e-3;
  let hi = 6;
  if (g(hi) <= 0) return hi;
  if (g(lo) > 0) return lo;
  for (let i = 0; i < 50; i++) {
    const mid = 0.5 * (lo + hi);
    if (g(mid) <= 0) lo = mid;
    else hi = mid;
  }
  return lo;
}

/* ------------------------------------------------------------------ */
/* Lorenz                                                              */
/* ------------------------------------------------------------------ */

export const LORENZ_LAMBDA = 0.9056; // mayor exponente de Lyapunov (Sprott, 2003)
export function lorenzRK4(u0: [number, number, number], h: number, n: number, every: number): [number, number, number][] {
  let [x, y, z] = u0;
  const F = (a: number, b: number, c: number): [number, number, number] => [10 * (b - a), a * (28 - c) - b, a * b - (8 / 3) * c];
  const out: [number, number, number][] = [[x, y, z]];
  for (let k = 1; k <= n; k++) {
    const k1 = F(x, y, z);
    const k2 = F(x + 0.5 * h * k1[0], y + 0.5 * h * k1[1], z + 0.5 * h * k1[2]);
    const k3 = F(x + 0.5 * h * k2[0], y + 0.5 * h * k2[1], z + 0.5 * h * k2[2]);
    const k4 = F(x + h * k3[0], y + h * k3[1], z + h * k3[2]);
    x += (h / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]);
    y += (h / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]);
    z += (h / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]);
    if (k % every === 0) out.push([x, y, z]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Ayudas de dibujo                                                    */
/* ------------------------------------------------------------------ */

/** texto SVG anclado a coordenadas matemáticas del Plot */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], color = 'var(--viz-text)', size = 12, weight = 500 }: { at: [number, number]; children: ReactNode; anchor?: 'start' | 'middle' | 'end'; offset?: [number, number]; color?: string; size?: number; weight?: number }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    { x: r2(sx(at[0]) + offset[0]), y: r2(sy(at[1]) + offset[1]), textAnchor: anchor, fill: color, style: { font: `${weight} ${size}px var(--font-sans)`, paintOrder: 'stroke', stroke: 'var(--viz-surface)', strokeWidth: 3 } },
    children,
  );
}

/** círculos pequeños en coordenadas matemáticas, en un solo path (miles de puntos sin coste) */
export function Dots({ points, r = 2.2, color, hollow = false, opacity = 1 }: { points: [number, number][]; r?: number; color: string; hollow?: boolean; opacity?: number }) {
  const { sx, sy } = usePlot();
  let d = '';
  for (const [x, y] of points) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const cx = r2(sx(x));
    const cy = r2(sy(y));
    d += `M${r2(cx - r)},${cy}a${r},${r} 0 1,0 ${2 * r},0a${r},${r} 0 1,0 ${-2 * r},0`;
  }
  return createElement('path', { d, fill: hollow ? 'none' : color, stroke: hollow ? color : 'none', strokeWidth: hollow ? 1.4 : 0, opacity });
}

/** se monta solo en el cliente (para cálculos pesados que no deben ir al HTML del servidor) */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** formato de potencias de 10 para ejes logarítmicos: 1e-6 → 10⁻⁶ */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function pow10(v: number): string {
  const k = Math.round(Math.log10(v));
  if (Math.abs(v - 10 ** k) > 1e-9 * 10 ** k) return v.toPrecision(2);
  if (k === 0) return '1';
  if (k === 1) return '10';
  return `10${String(k).split('').map((ch) => SUP[ch] ?? ch).join('')}`;
}

/** notación científica legible: 3.2e-7 → 3.2·10⁻⁷ */
export function sci(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return '∞';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e-2 && a < 1e4) {
    const s = Number(v.toPrecision(digits + 1)).toString();
    return s.startsWith('-') ? `−${s.slice(1)}` : s;
  }
  const k = Math.floor(Math.log10(a));
  const m = v / 10 ** k;
  const ms = m.toFixed(digits - 1);
  const sign = ms.startsWith('-') ? '−' : '';
  return `${sign}${ms.replace('-', '')}·10${String(k).split('').map((ch) => SUP[ch] ?? ch).join('')}`;
}
