// Utilidades de los interactivos de m06-l26: normas y sus duales en el plano, SVD por Jacobi de un lado,
// Newton-Schulz, la gaussiana 1D del gradiente natural y el entrenamiento de una capa lineal de juguete.
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

/** píxel redondeado a centésimas: servidor y navegador coinciden */
export const px = (v: number) => Math.round(v * 100) / 100;

/**
 * false en el servidor y en el primer render del cliente, true después. Las figuras con mucha aritmética de coma
 * flotante (exp, log, potencias) se dibujan solo cuando vale true: así no hay avisos de hidratación por diferencias
 * en el último dígito entre Node y el navegador.
 */
export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Texto SVG en coordenadas matemáticas (dentro de <Plot>). */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: { fill: 'var(--viz-text)', fontFamily: 'var(--font-sans)', fontSize: 11.5, fontWeight: 500, fontVariantNumeric: 'tabular-nums', ...style },
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Normas en R² y descenso más pronunciado                              */
/* ------------------------------------------------------------------ */

export type NormKind = 'l2' | 'l1' | 'linf' | 'lp' | 'ell';

export interface NormSpec {
  kind: NormKind;
  /** exponente de ℓp */
  p: number;
  /** elipse: P = R diag(1/κ, 1) Rᵀ, con R el giro de ángulo `angle` (radianes). Bola de semiejes √κ y 1. */
  kappa: number;
  angle: number;
}

export function ellipseP(kappa: number, angle: number): [[number, number], [number, number]] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const a = 1 / kappa;
  const b = 1;
  return [
    [a * c * c + b * s * s, (a - b) * c * s],
    [(a - b) * c * s, a * s * s + b * c * c],
  ];
}

export function ellipsePinv(kappa: number, angle: number): [[number, number], [number, number]] {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const a = kappa;
  const b = 1;
  return [
    [a * c * c + b * s * s, (a - b) * c * s],
    [(a - b) * c * s, a * s * s + b * c * c],
  ];
}

/** frontera de la bola unidad, como polígono cerrado */
export function unitBall(n: NormSpec, samples = 240): Vec2[] {
  if (n.kind === 'l1') return [[1, 0], [0, 1], [-1, 0], [0, -1]];
  if (n.kind === 'linf') return [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const pts: Vec2[] = [];
  for (let i = 0; i < samples; i++) {
    const t = (2 * Math.PI * i) / samples;
    const c = Math.cos(t);
    const s = Math.sin(t);
    if (n.kind === 'l2') pts.push([c, s]);
    else if (n.kind === 'lp') {
      const e = 2 / n.p;
      pts.push([Math.sign(c) * Math.abs(c) ** e, Math.sign(s) * Math.abs(s) ** e]);
    } else {
      // elipse de semiejes √κ (en la dirección `angle`) y 1
      const a = Math.sqrt(n.kappa);
      const x = a * c;
      const y = s;
      const ca = Math.cos(n.angle);
      const sa = Math.sin(n.angle);
      pts.push([ca * x - sa * y, sa * x + ca * y]);
    }
  }
  return pts;
}

export interface Steepest {
  /** minimizador de ⟨g, d⟩ en la bola unidad (un punto del conjunto óptimo) */
  d: Vec2;
  /** si el conjunto óptimo es una arista: sus extremos */
  face: [Vec2, Vec2] | null;
  /** norma dual ‖g‖_* = −min ⟨g, d⟩ */
  dual: number;
}

// empate exacto (salvo redondeo): el imán del interactivo coloca g justo sobre el eje o la diagonal, y fuera de ahí
// el óptimo es un vértice aunque el empate esté cerca
const TIE = 1e-9;

export function steepest(g: Vec2, n: NormSpec): Steepest {
  const [g1, g2] = g;
  const ng = Math.hypot(g1, g2);
  if (ng < 1e-12) return { d: [0, 0], face: null, dual: 0 };
  if (n.kind === 'l2') return { d: [-g1 / ng, -g2 / ng], face: null, dual: ng };
  if (n.kind === 'linf') {
    const dual = Math.abs(g1) + Math.abs(g2);
    if (Math.abs(g1) < TIE * ng) {
      const y = -Math.sign(g2);
      return { d: [0, y], face: [[-1, y], [1, y]], dual };
    }
    if (Math.abs(g2) < TIE * ng) {
      const x = -Math.sign(g1);
      return { d: [x, 0], face: [[x, -1], [x, 1]], dual };
    }
    return { d: [-Math.sign(g1), -Math.sign(g2)], face: null, dual };
  }
  if (n.kind === 'l1') {
    const dual = Math.max(Math.abs(g1), Math.abs(g2));
    if (Math.abs(Math.abs(g1) - Math.abs(g2)) < TIE * ng) {
      const a: Vec2 = [-Math.sign(g1), 0];
      const b: Vec2 = [0, -Math.sign(g2)];
      return { d: [a[0] / 2, b[1] / 2], face: [a, b], dual };
    }
    return Math.abs(g1) > Math.abs(g2) ? { d: [-Math.sign(g1), 0], face: null, dual } : { d: [0, -Math.sign(g2)], face: null, dual };
  }
  if (n.kind === 'lp') {
    const q = n.p / (n.p - 1);
    const dual = (Math.abs(g1) ** q + Math.abs(g2) ** q) ** (1 / q);
    const d: Vec2 = [-Math.sign(g1) * (Math.abs(g1) / dual) ** (q - 1), -Math.sign(g2) * (Math.abs(g2) / dual) ** (q - 1)];
    return { d, face: null, dual };
  }
  // elíptica: ‖d‖_P = √(dᵀPd), dual ‖g‖_{P⁻¹}, d = −P⁻¹g / ‖g‖_{P⁻¹}
  const Pi = ellipsePinv(n.kappa, n.angle);
  const h: Vec2 = [Pi[0][0] * g1 + Pi[0][1] * g2, Pi[1][0] * g1 + Pi[1][1] * g2];
  const dual = Math.sqrt(g1 * h[0] + g2 * h[1]);
  return { d: [-h[0] / dual, -h[1] / dual], face: null, dual };
}

/* ------------------------------------------------------------------ */
/* Álgebra de matrices pequeñas (filas de number[])                     */
/* ------------------------------------------------------------------ */

export type Mat = number[][];

export const zeros = (m: number, n: number): Mat => Array.from({ length: m }, () => new Array(n).fill(0));
export const transpose = (A: Mat): Mat => A[0].map((_, j) => A.map((r) => r[j]));
export function matmul(A: Mat, B: Mat): Mat {
  const m = A.length;
  const k = B.length;
  const n = B[0].length;
  const C = zeros(m, n);
  for (let i = 0; i < m; i++) {
    const Ci = C[i];
    const Ai = A[i];
    for (let l = 0; l < k; l++) {
      const a = Ai[l];
      if (a === 0) continue;
      const Bl = B[l];
      for (let j = 0; j < n; j++) Ci[j] += a * Bl[j];
    }
  }
  return C;
}
export const frob = (A: Mat) => Math.sqrt(A.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0));
export const scaleM = (A: Mat, s: number): Mat => A.map((r) => r.map((x) => x * s));

/**
 * Valores singulares y factor polar de A (m×n) por Jacobi de un lado sobre las columnas de la orientación con menos
 * columnas. Devuelve los valores singulares en orden decreciente y Q = UVᵀ (con los valores nulos tratados como 0).
 */
export function svdPolar(A: Mat): { s: number[]; Q: Mat } {
  const m = A.length;
  const n = A[0].length;
  const tr = n > m;
  const B = tr ? transpose(A) : A.map((r) => r.slice()); // B es p×q con q ≤ p
  const p = B.length;
  const q = B[0].length;
  const V = zeros(q, q);
  for (let i = 0; i < q; i++) V[i][i] = 1;
  for (let sweep = 0; sweep < 30; sweep++) {
    let off = 0;
    for (let i = 0; i < q - 1; i++) {
      for (let j = i + 1; j < q; j++) {
        let a = 0;
        let b = 0;
        let c = 0;
        for (let r = 0; r < p; r++) {
          const x = B[r][i];
          const y = B[r][j];
          a += x * x;
          b += y * y;
          c += x * y;
        }
        if (Math.abs(c) <= 1e-15 * Math.sqrt(a * b) || c === 0) continue;
        off = Math.max(off, Math.abs(c) / Math.sqrt(a * b));
        const zeta = (b - a) / (2 * c);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const cs = 1 / Math.sqrt(1 + t * t);
        const sn = cs * t;
        for (let r = 0; r < p; r++) {
          const x = B[r][i];
          const y = B[r][j];
          B[r][i] = cs * x - sn * y;
          B[r][j] = sn * x + cs * y;
        }
        for (let r = 0; r < q; r++) {
          const x = V[r][i];
          const y = V[r][j];
          V[r][i] = cs * x - sn * y;
          V[r][j] = sn * x + cs * y;
        }
      }
    }
    if (off < 1e-13) break;
  }
  const s = new Array(q).fill(0).map((_, j) => Math.sqrt(B.reduce((t, r) => t + r[j] * r[j], 0)));
  const smax = Math.max(...s, 1e-300);
  // U = B Σ⁻¹ (columnas), Q_B = U Vᵀ
  const U = B.map((r) => r.map((x, j) => (s[j] > 1e-12 * smax ? x / s[j] : 0)));
  const QB = matmul(U, transpose(V));
  const Q = tr ? transpose(QB) : QB;
  return { s: s.slice().sort((x, y) => y - x), Q };
}

/** Newton-Schulz con el polinomio impar p(x) = a x + b x³ + c x⁵ aplicado a la matriz (normalizada por Frobenius). */
export function newtonSchulz(G: Mat, steps: number, coef: [number, number, number] = [3.4445, -4.775, 2.0315]): Mat {
  const [a, b, c] = coef;
  const tr = G.length > G[0].length;
  let X = tr ? transpose(G) : G.map((r) => r.slice());
  const f = frob(X) + 1e-12;
  X = scaleM(X, 1 / f);
  for (let k = 0; k < steps; k++) {
    const A = matmul(X, transpose(X));
    const A2 = matmul(A, A);
    const Bm = A.map((r, i) => r.map((x, j) => b * x + c * A2[i][j]));
    const BX = matmul(Bm, X);
    X = X.map((r, i) => r.map((x, j) => a * x + BX[i][j]));
  }
  return tr ? transpose(X) : X;
}

/** p(σ) = aσ + bσ³ + cσ⁵ y su composición k veces (con tope para no desbordar) */
export const nsPoly = (s: number, [a, b, c]: [number, number, number]) => {
  const s2 = s * s;
  return s * (a + s2 * (b + c * s2));
};
export function nsIter(s: number, coef: [number, number, number], k: number): number {
  let x = s;
  for (let i = 0; i < k; i++) {
    x = nsPoly(x, coef);
    if (!Number.isFinite(x) || Math.abs(x) > 1e6) return Math.sign(x || 1) * 1e6;
  }
  return x;
}

/* ------------------------------------------------------------------ */
/* Gaussiana 1D: pérdida, gradientes y las cuatro dinámicas             */
/* ------------------------------------------------------------------ */

/** pérdida = KL(N(0, 1) ‖ N(μ, σ²)), la log-verosimilitud negativa esperada menos su mínimo */
export const gaussLoss = (mu: number, sig: number) => Math.log(sig) + (mu * mu + 1) / (2 * sig * sig) - 0.5;
/** KL(N(μ₁, σ₁²) ‖ N(μ₂, σ₂²)) */
export const klGauss = (m1: number, s1: number, m2: number, s2: number) => Math.log(s2 / s1) + (s1 * s1 + (m1 - m2) ** 2) / (2 * s2 * s2) - 0.5;

export type GaussRun = 'gdSig' | 'gdLog' | 'ngSig' | 'ngLog';

/** trayectoria en (μ, σ); se detiene si σ ≤ 0 o si diverge */
export function gaussRun(kind: GaussRun, mu0: number, sig0: number, eta: number, K: number): { pts: Vec2[]; broke: boolean } {
  let mu = mu0;
  let sig = sig0;
  const pts: Vec2[] = [[mu, sig]];
  for (let k = 0; k < K; k++) {
    const r = mu * mu + 1;
    const gm = mu / (sig * sig);
    const gs = 1 / sig - r / sig ** 3;
    if (kind === 'gdSig') {
      mu -= eta * gm;
      sig -= eta * gs;
    } else if (kind === 'gdLog') {
      mu -= eta * gm;
      sig = sig * Math.exp(-eta * sig * gs);
    } else if (kind === 'ngSig') {
      mu -= eta * sig * sig * gm;
      sig -= eta * ((sig * sig) / 2) * gs;
    } else {
      mu -= eta * sig * sig * gm;
      sig = sig * Math.exp(-eta * 0.5 * sig * gs);
    }
    if (!(sig > 1e-6) || !Number.isFinite(mu) || !Number.isFinite(sig) || Math.abs(mu) > 1e3 || sig > 1e3) return { pts, broke: true };
    pts.push([mu, sig]);
  }
  return { pts, broke: false };
}

/* ------------------------------------------------------------------ */
/* Una capa lineal de juguete entrenada con SGD                         */
/* ------------------------------------------------------------------ */

export interface LayerHistory {
  /** gradiente de minilote en cada paso */
  G: Mat[];
  /** pérdida poblacional en cada paso */
  loss: number[];
}

/**
 * Regresión lineal maestro-alumno y = W* x + ruido, con x ~ N(0, diag(λ)), λ_j = j^(−β).
 * Se entrena W (d_out × d_in) desde 0 con SGD (lote B) y se guardan los gradientes de minilote.
 */
export function trainLayer({ dOut, dIn, beta, steps, lr, batch = 8, seed = 7 }: { dOut: number; dIn: number; beta: number; steps: number; lr: number; batch?: number; seed?: number }): LayerHistory {
  const R = rng(seed);
  const lam = Array.from({ length: dIn }, (_, j) => (j + 1) ** -beta);
  const sd = lam.map(Math.sqrt);
  const Wstar: Mat = Array.from({ length: dOut }, () => Array.from({ length: dIn }, () => R.normal() / Math.sqrt(dIn) * 3));
  let W = zeros(dOut, dIn);
  const G: Mat[] = [];
  const loss: number[] = [];
  for (let t = 0; t <= steps; t++) {
    // pérdida poblacional ½ E‖(W − W*)x‖² = ½ Σ_ij (W − W*)_ij² λ_j
    let L = 0;
    for (let i = 0; i < dOut; i++) for (let j = 0; j < dIn; j++) L += 0.5 * (W[i][j] - Wstar[i][j]) ** 2 * lam[j];
    loss.push(L);
    const g = zeros(dOut, dIn);
    for (let b = 0; b < batch; b++) {
      const x = sd.map((s) => s * R.normal());
      for (let i = 0; i < dOut; i++) {
        let e = 0.3 * R.normal();
        for (let j = 0; j < dIn; j++) e += (W[i][j] - Wstar[i][j]) * x[j];
        const gi = g[i];
        for (let j = 0; j < dIn; j++) gi[j] += (e * x[j]) / batch;
      }
    }
    G.push(g);
    W = W.map((r, i) => r.map((w, j) => w - lr * g[i][j]));
  }
  return { G, loss };
}
