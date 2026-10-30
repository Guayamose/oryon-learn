import { createElement, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { rng, usePlot, type Vec2 } from '@/widgets/kit';

/*
  Utilidades de m06-l22 (optimización de orden cero): funciones de prueba en 2D, el estimador de suavizado
  gaussiano, CMA-ES, Nelder-Mead y búsqueda por patrones, y piezas de dibujo comunes.
  Todo lo que hace optimizaciones completas se ejecuta solo en el cliente (ClientOnly): Math.exp, Math.log o
  Math.cos pueden diferir en el último bit entre Node y el navegador y romper la hidratación.
*/

export type M2 = [[number, number], [number, number]];

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Tres cifras significativas, notación exponencial fuera de [1e-3, 1e4) y signo menos tipográfico. */
export function fnum(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  let s: string;
  if (a === 0) s = '0';
  else if (a >= 1e4 || a < 1e-3) s = x.toExponential(Math.max(0, digits - 1)).replace('e+', 'e');
  else s = String(Number(x.toPrecision(digits)));
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Etiquetas de ejes logarítmicos: 1e-3, 10, 1e4. */
export function logTick(v: number): string {
  if (!(v > 0)) return '0';
  const e = Math.round(Math.log10(v));
  if (Math.abs(v - 10 ** e) < 1e-9 * v) {
    if (e >= 0 && e <= 3) return String(10 ** e);
    return `1e${e}`.replace('-', '−');
  }
  return fnum(v, 2);
}

export const r2 = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Álgebra 2×2                                                         */
/* ------------------------------------------------------------------ */

/** Autovalores (ascendentes) y autovectores unitarios de una simétrica 2×2. */
export function eigSym2(a: M2): { vals: [number, number]; vecs: [Vec2, Vec2] } {
  const p = a[0][0];
  const q = a[0][1];
  const r = a[1][1];
  const m = (p + r) / 2;
  const h = Math.hypot((p - r) / 2, q);
  const l1 = m - h;
  const l2 = m + h;
  // ángulo del autovector del mayor autovalor
  const th = 0.5 * Math.atan2(2 * q, p - r);
  const v2: Vec2 = [Math.cos(th), Math.sin(th)];
  const v1: Vec2 = [-Math.sin(th), Math.cos(th)];
  return { vals: [l1, l2], vecs: [v1, v2] };
}

/** Ángulo entre dos rectas (en grados, en [0, 90]). */
export function lineAngleDeg(u: Vec2, v: Vec2): number {
  const c = Math.abs(u[0] * v[0] + u[1] * v[1]) / (Math.hypot(...u) * Math.hypot(...v));
  return (Math.acos(Math.min(1, c)) * 180) / Math.PI;
}

/** Puntos de la elipse {m + s·A^{1/2} (cos t, sin t)} con A simétrica definida positiva. */
export function ellipsePts(m: Vec2, A: M2, s: number, n = 120): Vec2[] {
  const e = eigSym2(A);
  const r1 = Math.sqrt(Math.max(e.vals[0], 0)) * s;
  const r2_ = Math.sqrt(Math.max(e.vals[1], 0)) * s;
  const pts: Vec2[] = [];
  for (let i = 0; i <= n; i++) {
    const t = (2 * Math.PI * i) / n;
    const a = Math.cos(t) * r1;
    const b = Math.sin(t) * r2_;
    pts.push([m[0] + a * e.vecs[0][0] + b * e.vecs[1][0], m[1] + a * e.vecs[0][1] + b * e.vecs[1][1]]);
  }
  return pts;
}

/* ------------------------------------------------------------------ */
/* Problemas de prueba en 2D                                           */
/* ------------------------------------------------------------------ */

export interface Prob2 {
  key: string;
  label: string;
  f: (x: number, y: number) => number;
  grad: (x: number, y: number) => Vec2;
  x: [number, number];
  y: [number, number];
  levels: number[];
  fstar: number;
  xstar: Vec2;
  /** hessiano constante (solo cuadráticas) */
  H?: M2;
}

/** Cuadrática rotada f = ½ (x − c)ᵀ H (x − c) con autovalores 2.4 y 2.4/κ y eje lento a θ grados. */
export function rotatedQuad(kappa: number, deg: number): Prob2 {
  const th = (deg * Math.PI) / 180;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const big = 2.4;
  const small = big / kappa;
  // eje lento (autovalor pequeño) en la dirección (c, s)
  const H: M2 = [
    [small * c * c + big * s * s, (small - big) * c * s],
    [(small - big) * c * s, small * s * s + big * c * c],
  ];
  const cx = 0.6;
  const cy = 0.35;
  const f = (x: number, y: number) => {
    const u = x - cx;
    const v = y - cy;
    return 0.5 * (H[0][0] * u * u + 2 * H[0][1] * u * v + H[1][1] * v * v);
  };
  const grad = (x: number, y: number): Vec2 => {
    const u = x - cx;
    const v = y - cy;
    return [H[0][0] * u + H[0][1] * v, H[0][1] * u + H[1][1] * v];
  };
  return {
    key: 'quad',
    label: 'Cuadrática rotada',
    f,
    grad,
    x: [-3, 3],
    y: [-2.4, 2.4],
    levels: [0.01, 0.05, 0.15, 0.35, 0.7, 1.2, 2, 3.2, 5, 7.5],
    fstar: 0,
    xstar: [cx, cy],
    H,
  };
}

export const rosenbrock: Prob2 = {
  key: 'rosen',
  label: 'Rosenbrock',
  f: (x, y) => (1 - x) ** 2 + 100 * (y - x * x) ** 2,
  grad: (x, y) => [-2 * (1 - x) - 400 * x * (y - x * x), 200 * (y - x * x)],
  x: [-2, 2],
  y: [-1, 3],
  levels: [0.03, 0.15, 0.5, 1.5, 4, 10, 25, 60, 140, 320, 700],
  fstar: 0,
  xstar: [1, 1],
};

/** Contraejemplo de McKinnon (1998) con τ = 2, θ = 6, φ = 60: estrictamente convexa y C¹. */
export const MCK = { theta: 6, phi: 60 };
export const mckinnon: Prob2 = {
  key: 'mck',
  label: 'McKinnon',
  f: (x, y) => (x <= 0 ? MCK.theta * MCK.phi * x * x : MCK.theta * x * x) + y + y * y,
  grad: (x, y) => [x <= 0 ? 2 * MCK.theta * MCK.phi * x : 2 * MCK.theta * x, 1 + 2 * y],
  x: [-0.5, 1.3],
  y: [-0.8, 1.15],
  levels: [-0.22, -0.15, -0.05, 0.1, 0.35, 0.75, 1.3, 2.1, 3.2, 4.6, 6.4],
  fstar: -0.25,
  xstar: [0, -0.5],
};
export const MCK_SIMPLEX: Vec2[] = [
  [0, 0],
  [1, 1],
  [(1 + Math.sqrt(33)) / 8, (1 - Math.sqrt(33)) / 8],
];

/** Niveles lineales para una ventana arbitraria (modo «seguir»): cuantiles de f sobre una rejilla. */
export function windowLevels(f: (x: number, y: number) => number, xs: [number, number], ys: [number, number], n = 12): number[] {
  const vals: number[] = [];
  const k = 14;
  for (let i = 0; i <= k; i++)
    for (let j = 0; j <= k; j++) vals.push(f(xs[0] + ((xs[1] - xs[0]) * i) / k, ys[0] + ((ys[1] - ys[0]) * j) / k));
  vals.sort((a, b) => a - b);
  const out: number[] = [];
  for (let i = 1; i <= n; i++) {
    const v = vals[Math.min(vals.length - 1, Math.round(((vals.length - 1) * i) / (n + 1)))];
    if (!out.length || v > out[out.length - 1] + 1e-15 * Math.max(1, Math.abs(v))) out.push(v);
  }
  return out;
}

/** Ventana cuadrada (en unidades, con el aspecto de la ventana base) centrada en c con semiancho h. */
export function windowAround(c: Vec2, h: number, base: Prob2): { x: [number, number]; y: [number, number] } {
  const asp = (base.y[1] - base.y[0]) / (base.x[1] - base.x[0]);
  return { x: [c[0] - h, c[0] + h], y: [c[1] - h * asp, c[1] + h * asp] };
}

/* ------------------------------------------------------------------ */
/* Interactivo 1: suavizado gaussiano                                  */
/* ------------------------------------------------------------------ */

/** f(x, y) = ½(a₁x² + a₂y²) + A(2 − cos ωx − cos ωy): un cuenco con rugosidad de alta frecuencia. */
export const RUG = { a1: 0.32, a2: 0.85, A: 0.2, w: 2 * Math.PI * 1.2 };

export const rugF = (x: number, y: number) => 0.5 * (RUG.a1 * x * x + RUG.a2 * y * y) + RUG.A * (2 - Math.cos(RUG.w * x) - Math.cos(RUG.w * y));

/** Factor de atenuación de la rugosidad: E[cos ω(x + σu)] = e^{−ω²σ²/2} cos ωx. */
export const rugDamp = (s: number) => Math.exp(-0.5 * RUG.w * RUG.w * s * s);

/** Suavizada exacta: f_σ = ½(a₁(x² + σ²) + a₂(y² + σ²)) + A(2 − e^{−ω²σ²/2}(cos ωx + cos ωy)). */
export const rugFs = (x: number, y: number, s: number) =>
  0.5 * (RUG.a1 * (x * x + s * s) + RUG.a2 * (y * y + s * s)) + RUG.A * (2 - rugDamp(s) * (Math.cos(RUG.w * x) + Math.cos(RUG.w * y)));

export const rugGradS = (x: number, y: number, s: number): Vec2 => [
  RUG.a1 * x + RUG.A * RUG.w * rugDamp(s) * Math.sin(RUG.w * x),
  RUG.a2 * y + RUG.A * RUG.w * rugDamp(s) * Math.sin(RUG.w * y),
];

export type EstKind = 'central' | 'forward';

export interface Estimate {
  g: Vec2;
  /** pares de puntos evaluados: p = x + σu, q = x − σu (o null si es hacia delante) y la diferencia normalizada */
  pts: { p: Vec2; q: Vec2 | null; d: number }[];
  evals: number;
}

/** Estimador de suavizado gaussiano con N direcciones, sobre la función rugosa. */
export function estimateRug(x: Vec2, s: number, N: number, kind: EstKind, seed: number, withPts = true): Estimate {
  const R = rng(seed);
  let g0 = 0;
  let g1 = 0;
  const pts: Estimate['pts'] = [];
  const fx = rugF(x[0], x[1]);
  for (let i = 0; i < N; i++) {
    const u: Vec2 = [R.normal(), R.normal()];
    const p: Vec2 = [x[0] + s * u[0], x[1] + s * u[1]];
    const fp = rugF(p[0], p[1]);
    let d: number;
    let q: Vec2 | null = null;
    if (kind === 'central') {
      q = [x[0] - s * u[0], x[1] - s * u[1]];
      d = (fp - rugF(q[0], q[1])) / (2 * s);
    } else {
      d = (fp - fx) / s;
    }
    g0 += d * u[0];
    g1 += d * u[1];
    if (withPts) pts.push({ p, q, d });
  }
  return { g: [g0 / N, g1 / N], pts, evals: kind === 'central' ? 2 * N : N + 1 };
}

/**
 * Error cuadrático relativo E‖ĝ − ∇f‖²/‖∇f‖² del estimador antitético con N direcciones para una f lineal (o
 * cuadrática) en dimensión d, por Monte Carlo con M repeticiones. La teoría da exactamente (d + 1)/N.
 */
export function dimMse(d: number, N: number, M: number, seed: number): number {
  const R = rng(seed);
  // gradiente a = (1, 1, ..., 1)/√d, ‖a‖ = 1: la distribución de u es isótropa, así que da igual cuál
  const a = 1 / Math.sqrt(d);
  const u = new Float64Array(d);
  const g = new Float64Array(d);
  let acc = 0;
  for (let m = 0; m < M; m++) {
    g.fill(0);
    for (let i = 0; i < N; i++) {
      let dot = 0;
      for (let k = 0; k < d; k++) {
        u[k] = R.normal();
        dot += a * u[k];
      }
      for (let k = 0; k < d; k++) g[k] += dot * u[k];
    }
    let e = 0;
    for (let k = 0; k < d; k++) {
      const diff = g[k] / N - a;
      e += diff * diff;
    }
    acc += e;
  }
  return acc / M;
}

/* ------------------------------------------------------------------ */
/* Interactivo 2: CMA-ES en 2D                                         */
/* ------------------------------------------------------------------ */

export interface CmaGen {
  m: Vec2;
  sigma: number;
  C: M2;
  /** muestras de esta generación, ya ordenadas de mejor a peor */
  X: Vec2[];
  fx: number[];
  mu: number;
  /** media siguiente */
  mNext: Vec2;
  fm: number;
  psRatio: number;
  evals: number;
}

export interface CmaParams {
  lam: number;
  mu: number;
  w: number[];
  muEff: number;
  cs: number;
  ds: number;
  cc: number;
  c1: number;
  cmu: number;
  chi: number;
}

/** Parámetros por defecto de Hansen (2016) para dimensión n y población λ. */
export function cmaParams(n: number, lam: number, adaptC = true): CmaParams {
  const mu = Math.floor(lam / 2);
  const w0: number[] = [];
  for (let i = 1; i <= mu; i++) w0.push(Math.log((lam + 1) / 2) - Math.log(i));
  const sw = w0.reduce((a, b) => a + b, 0);
  const w = w0.map((v) => v / sw);
  const muEff = 1 / w.reduce((a, b) => a + b * b, 0);
  const cs = (muEff + 2) / (n + muEff + 5);
  const ds = 1 + 2 * Math.max(0, Math.sqrt((muEff - 1) / (n + 1)) - 1) + cs;
  const cc = (4 + muEff / n) / (n + 4 + (2 * muEff) / n);
  const c1 = adaptC ? 2 / ((n + 1.3) ** 2 + muEff) : 0;
  const cmu = adaptC ? Math.min(1 - c1, (2 * (muEff - 2 + 1 / muEff)) / ((n + 2) ** 2 + muEff)) : 0;
  const chi = Math.sqrt(n) * (1 - 1 / (4 * n) + 1 / (21 * n * n));
  return { lam, mu, w, muEff, cs, ds, cc, c1, cmu, chi };
}

/** (μ/μ_w, λ)-CMA-ES completo en 2D. Devuelve una entrada por generación (más la final). */
export function cmaRun2(prob: Prob2, start: Vec2, sigma0: number, lam: number, seed: number, adaptC: boolean, maxGen: number): CmaGen[] {
  const R = rng(seed);
  const P = cmaParams(2, lam, adaptC);
  let m: Vec2 = [start[0], start[1]];
  let sigma = sigma0;
  let C: M2 = [
    [1, 0],
    [0, 1],
  ];
  let ps: Vec2 = [0, 0];
  let pc: Vec2 = [0, 0];
  const out: CmaGen[] = [];
  let evals = 0;
  for (let g = 0; g < maxGen; g++) {
    const e = eigSym2(C);
    const D = [Math.sqrt(Math.max(e.vals[0], 1e-300)), Math.sqrt(Math.max(e.vals[1], 1e-300))];
    const B = e.vecs;
    const Ys: Vec2[] = [];
    const Xs: Vec2[] = [];
    const fs: number[] = [];
    for (let k = 0; k < lam; k++) {
      const z0 = R.normal() * D[0];
      const z1 = R.normal() * D[1];
      const y: Vec2 = [B[0][0] * z0 + B[1][0] * z1, B[0][1] * z0 + B[1][1] * z1];
      const x: Vec2 = [m[0] + sigma * y[0], m[1] + sigma * y[1]];
      Ys.push(y);
      Xs.push(x);
      fs.push(prob.f(x[0], x[1]));
    }
    evals += lam;
    const order = fs.map((_, i) => i).sort((a, b) => fs[a] - fs[b]);
    const yw: Vec2 = [0, 0];
    for (let i = 0; i < P.mu; i++) {
      yw[0] += P.w[i] * Ys[order[i]][0];
      yw[1] += P.w[i] * Ys[order[i]][1];
    }
    const mNext: Vec2 = [m[0] + sigma * yw[0], m[1] + sigma * yw[1]];
    // C^{-1/2} y_w = B D^{-1} Bᵀ y_w
    const b0 = (B[0][0] * yw[0] + B[0][1] * yw[1]) / D[0];
    const b1 = (B[1][0] * yw[0] + B[1][1] * yw[1]) / D[1];
    const wy: Vec2 = [B[0][0] * b0 + B[1][0] * b1, B[0][1] * b0 + B[1][1] * b1];
    const ks = Math.sqrt(P.cs * (2 - P.cs) * P.muEff);
    ps = [(1 - P.cs) * ps[0] + ks * wy[0], (1 - P.cs) * ps[1] + ks * wy[1]];
    const psn = Math.hypot(...ps);
    const hs = psn / Math.sqrt(1 - (1 - P.cs) ** (2 * (g + 1))) < (1.4 + 2 / 3) * P.chi ? 1 : 0;
    const kc = Math.sqrt(P.cc * (2 - P.cc) * P.muEff);
    pc = [(1 - P.cc) * pc[0] + hs * kc * yw[0], (1 - P.cc) * pc[1] + hs * kc * yw[1]];
    const rm: M2 = [
      [0, 0],
      [0, 0],
    ];
    for (let i = 0; i < P.mu; i++) {
      const y = Ys[order[i]];
      rm[0][0] += P.w[i] * y[0] * y[0];
      rm[0][1] += P.w[i] * y[0] * y[1];
      rm[1][1] += P.w[i] * y[1] * y[1];
    }
    const keep = 1 - P.c1 - P.cmu;
    const corr = (1 - hs) * P.cc * (2 - P.cc);
    const c00 = keep * C[0][0] + P.c1 * (pc[0] * pc[0] + corr * C[0][0]) + P.cmu * rm[0][0];
    const c01 = keep * C[0][1] + P.c1 * (pc[0] * pc[1] + corr * C[0][1]) + P.cmu * rm[0][1];
    const c11 = keep * C[1][1] + P.c1 * (pc[1] * pc[1] + corr * C[1][1]) + P.cmu * rm[1][1];
    out.push({
      m,
      sigma,
      C,
      X: order.map((i) => Xs[i]),
      fx: order.map((i) => fs[i]),
      mu: P.mu,
      mNext,
      fm: prob.f(m[0], m[1]),
      psRatio: psn / P.chi,
      evals,
    });
    C = [
      [c00, c01],
      [c01, c11],
    ];
    sigma *= Math.exp((P.cs / P.ds) * (psn / P.chi - 1));
    m = mNext;
    const gap = prob.f(m[0], m[1]) - prob.fstar;
    // mismo umbral que la lectura «Generaciones hasta f − f* < 10⁻¹²»
    if (gap < 1e-12 || sigma < 1e-9) break;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Interactivo 3: Nelder-Mead y búsqueda por patrones                  */
/* ------------------------------------------------------------------ */

export type NmOp = 'inicio' | 'r' | 'e' | 'oc' | 'ic' | 's';
export const NM_OP_LABEL: Record<NmOp, string> = {
  inicio: 'símplex inicial',
  r: 'reflexión',
  e: 'expansión',
  oc: 'contracción exterior',
  ic: 'contracción interior',
  s: 'encogimiento',
};
export const NM_OP_COLOR: Record<NmOp, string> = {
  inicio: 'var(--ink-2)',
  r: 'var(--viz-1)',
  e: 'var(--viz-3)',
  oc: 'var(--viz-2)',
  ic: 'var(--viz-7)',
  s: 'var(--viz-8)',
};

export interface Trial {
  p: Vec2;
  label: string;
  accepted: boolean;
}

export interface NmStep {
  /** símplex tras este paso, ordenado de mejor a peor */
  S: Vec2[];
  F: number[];
  /** símplex antes del paso (ordenado) */
  prev: Vec2[] | null;
  centroid: Vec2 | null;
  trials: Trial[];
  op: NmOp;
  evals: number;
}

const sortSimplex = (S: Vec2[], F: number[]) => {
  const idx = [0, 1, 2].sort((a, b) => F[a] - F[b] || a - b);
  return { S: idx.map((i) => S[i]), F: idx.map((i) => F[i]) };
};

/** Nelder-Mead en 2D con coeficientes (1, 2, ½, ½) y las reglas de desempate de Lagarias et al. (1998). */
export function nmRun(f: (x: number, y: number) => number, S0: Vec2[], maxIter: number): NmStep[] {
  let { S, F } = sortSimplex(
    S0.map((p) => [p[0], p[1]] as Vec2),
    S0.map((p) => f(p[0], p[1])),
  );
  let evals = 3;
  const steps: NmStep[] = [{ S, F, prev: null, centroid: null, trials: [], op: 'inicio', evals }];
  for (let it = 0; it < maxIter; it++) {
    const diam = Math.max(Math.hypot(S[1][0] - S[0][0], S[1][1] - S[0][1]), Math.hypot(S[2][0] - S[0][0], S[2][1] - S[0][1]));
    if (diam < 1e-10) break;
    const c: Vec2 = [(S[0][0] + S[1][0]) / 2, (S[0][1] + S[1][1]) / 2];
    const w = S[2];
    const at = (t: number): Vec2 => [c[0] + t * (c[0] - w[0]), c[1] + t * (c[1] - w[1])];
    const xr = at(1);
    const fr = f(xr[0], xr[1]);
    evals++;
    const trials: Trial[] = [];
    let nS = S.slice();
    let nF = F.slice();
    let op: NmOp;
    if (F[0] <= fr && fr < F[1]) {
      nS[2] = xr;
      nF[2] = fr;
      op = 'r';
      trials.push({ p: xr, label: 'r', accepted: true });
    } else if (fr < F[0]) {
      const xe = at(2);
      const fe = f(xe[0], xe[1]);
      evals++;
      if (fe < fr) {
        nS[2] = xe;
        nF[2] = fe;
        op = 'e';
        trials.push({ p: xr, label: 'r', accepted: false }, { p: xe, label: 'e', accepted: true });
      } else {
        nS[2] = xr;
        nF[2] = fr;
        op = 'r';
        trials.push({ p: xr, label: 'r', accepted: true }, { p: xe, label: 'e', accepted: false });
      }
    } else {
      let done = false;
      if (fr < F[2]) {
        const xc = at(0.5);
        const fc = f(xc[0], xc[1]);
        evals++;
        trials.push({ p: xr, label: 'r', accepted: false }, { p: xc, label: 'c', accepted: fc <= fr });
        if (fc <= fr) {
          nS[2] = xc;
          nF[2] = fc;
          op = 'oc';
          done = true;
        }
      } else {
        const xc = at(-0.5);
        const fc = f(xc[0], xc[1]);
        evals++;
        trials.push({ p: xr, label: 'r', accepted: false }, { p: xc, label: 'c', accepted: fc < F[2] });
        if (fc < F[2]) {
          nS[2] = xc;
          nF[2] = fc;
          op = 'ic';
          done = true;
        }
      }
      if (!done) {
        nS = [S[0], [(S[0][0] + S[1][0]) / 2, (S[0][1] + S[1][1]) / 2], [(S[0][0] + S[2][0]) / 2, (S[0][1] + S[2][1]) / 2]];
        nF = [F[0], f(nS[1][0], nS[1][1]), f(nS[2][0], nS[2][1])];
        evals += 2;
        op = 's';
      }
    }
    const prev = S;
    ({ S, F } = sortSimplex(nS, nF));
    steps.push({ S, F, prev, centroid: c, trials, op: op!, evals });
  }
  return steps;
}

export interface CsStep {
  x: Vec2;
  fx: number;
  delta: number;
  /** puntos sondeados en este paso (hasta el primero que mejora) */
  polled: Vec2[];
  success: boolean;
  evals: number;
}

const COMPASS: Vec2[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];

/** Búsqueda por coordenadas (compass search): sondea ±eᵢ con paso Δ, acepta la primera mejora y si no hay, Δ ← Δ/2. */
export function compassRun(f: (x: number, y: number) => number, x0: Vec2, delta0: number, maxIter: number): CsStep[] {
  let x: Vec2 = [x0[0], x0[1]];
  let fx = f(x[0], x[1]);
  let delta = delta0;
  let evals = 1;
  const steps: CsStep[] = [{ x, fx, delta, polled: [], success: false, evals }];
  for (let it = 0; it < maxIter && delta > 1e-10; it++) {
    const polled: Vec2[] = [];
    let moved = false;
    for (const d of COMPASS) {
      const y: Vec2 = [x[0] + delta * d[0], x[1] + delta * d[1]];
      const fy = f(y[0], y[1]);
      evals++;
      polled.push(y);
      if (fy < fx) {
        x = y;
        fx = fy;
        moved = true;
        break;
      }
    }
    const used = delta;
    if (!moved) delta /= 2;
    steps.push({ x, fx, delta: used, polled, success: moved, evals });
  }
  return steps;
}

/* ------------------------------------------------------------------ */
/* Piezas de interfaz                                                  */
/* ------------------------------------------------------------------ */

/** Renderiza los hijos solo en el cliente (ver la nota de cabecera). */
export function ClientOnly({ children, minHeight = 460 }: { children: ReactNode; minHeight?: number }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (ready) return createElement('div', null, children);
  return createElement(
    'div',
    {
      'aria-busy': 'true',
      style: { minHeight, display: 'grid', placeItems: 'center', color: 'var(--ink-3)', fontSize: '0.9rem', border: '1px dashed var(--line)', borderRadius: 8 },
    },
    'Cargando el interactivo…',
  );
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: r2(sx(at[0]) + offset[0]),
      y: r2(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: {
        fill: 'var(--ink-2)',
        fontFamily: 'var(--font-sans)',
        fontSize: 12,
        fontWeight: 600,
        fontVariantNumeric: 'tabular-nums',
        paintOrder: 'stroke',
        stroke: 'var(--viz-surface)',
        strokeWidth: 3,
        strokeLinejoin: 'round',
        pointerEvents: 'none',
        ...style,
      },
    },
    children,
  );
}

/** Círculos de radio fijo en píxeles (más ligeros que muchos PointMark). */
export function Dots({ pts, color, r = 3, opacity = 1, hollow = false }: { pts: Vec2[]; color: string; r?: number; opacity?: number; hollow?: boolean }) {
  const { sx, sy } = usePlot();
  return createElement(
    'g',
    { opacity },
    pts.map((p, i) =>
      createElement('circle', {
        key: i,
        cx: r2(sx(p[0])),
        cy: r2(sy(p[1])),
        r,
        fill: hollow ? 'var(--viz-surface)' : color,
        stroke: hollow ? color : 'var(--viz-surface)',
        strokeWidth: hollow ? 1.5 : 1,
      }),
    ),
  );
}
