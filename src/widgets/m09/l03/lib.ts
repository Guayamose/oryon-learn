/*
  Utilidades compartidas por los interactivos de m09-l03 (condicionamiento, estabilidad y error hacia atrás).
  - Formato científico con signo menos tipográfico.
  - Aritmética de precisión reducida: redondeo a p bits de mantisa (modelo estándar, redondeo al más cercano
    con empates al par) y float32 exacto con Math.fround.
  - Raíces del polinomio de Wilkinson perturbado (método de Aberth con evaluación en forma de producto).
  - La recurrencia I_n = 1 − n I_{n−1}.
  - Matrices de condición prescrita, eliminación con pivoteo, inversa y ecuaciones normales en float32,
    y κ₂ por Jacobi de un lado.
*/
import { createElement, useEffect, useState, type CSSProperties } from 'react';
import { usePlot, r2, rng, type Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };

/** Notación científica legible: 1.24 × 10⁻¹⁷. Para |x| entre 0.01 y 10⁴ usa notación decimal. */
export function sci(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'NaN';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '−' : '';
  if (a >= 0.01 && a < 1e4) {
    const d = a >= 100 ? Math.max(0, digits - 2) : a >= 10 ? Math.max(0, digits - 1) : digits;
    return sign + a.toFixed(d);
  }
  let e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  if (Number(m.toFixed(digits - 1 < 0 ? 0 : digits - 1)) >= 10) {
    e += 1;
    m /= 10;
  }
  const ms = m.toFixed(Math.max(0, digits - 1));
  const es = String(e)
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${sign}${ms} × 10${es}`;
}

/** Notación científica en LaTeX: 1.24 \times 10^{-17}. */
export function texSci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return String.raw`\infty`;
  if (x === 0) return '0';
  const a = Math.abs(x);
  const sign = x < 0 ? '-' : '';
  if (a >= 0.01 && a < 1e4) return sign + a.toFixed(a >= 100 ? 0 : a >= 10 ? 1 : digits);
  let e = Math.floor(Math.log10(a));
  let m = a / 10 ** e;
  if (Number(m.toFixed(Math.max(0, digits - 1))) >= 10) {
    e += 1;
    m /= 10;
  }
  return `${sign}${m.toFixed(Math.max(0, digits - 1))} \\times 10^{${e}}`;
}

/** Potencia de diez como etiqueta de eje: 10⁻⁸. */
export function pow10(e: number): string {
  if (e === 0) return '1';
  if (e === 1) return '10';
  return (
    '10' +
    String(e)
      .split('')
      .map((c) => SUP[c] ?? c)
      .join('')
  );
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  style,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  style?: CSSProperties;
}) {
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
        fontSize: 11.5,
        fontWeight: 500,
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

/** true solo en el cliente (para contenido que depende de cálculos con coma flotante sensibles). */
export function useMounted() {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/* ------------------------------------------------------------------ */
/* Aritmética de precisión reducida                                    */
/* ------------------------------------------------------------------ */

/**
 * Redondea x a p bits de mantisa (incluido el bit implícito), al más cercano y con empates al par.
 * Para p ≤ 52 es exacto: la escala por potencias de dos no redondea y Math.round se corrige en los empates.
 * Sin desbordamiento ni subnormales (los datos de los interactivos están lejos de esos límites).
 */
export function roundBits(x: number, p: number): number {
  if (x === 0 || !Number.isFinite(x)) return x;
  const e = Math.floor(Math.log2(Math.abs(x)));
  // ajuste por si log2 redondea en el borde de una potencia de dos
  let ee = e;
  if (2 ** ee > Math.abs(x)) ee -= 1;
  else if (2 ** (ee + 1) <= Math.abs(x)) ee += 1;
  const scale = 2 ** (p - 1 - ee); // |x|·scale ∈ [2^{p−1}, 2^p)
  const y = x * scale;
  let r = Math.round(y);
  if (Math.abs(y - Math.trunc(y)) === 0.5) r = 2 * Math.round(y / 2); // empate: al par
  return r / scale;
}

/** Unidad de redondeo de una aritmética con p bits de mantisa: u = 2^{−p}. */
export const unitRoundoff = (p: number) => 2 ** -p;

/* ------------------------------------------------------------------ */
/* Sistemas 2×2 en precisión p                                         */
/* ------------------------------------------------------------------ */

export type M2 = [[number, number], [number, number]];

/** Eliminación gaussiana con pivoteo parcial, cada operación redondeada a p bits. */
export function solveGEPP2(A: M2, b: Vec2, p: number): Vec2 {
  const fl = (x: number) => roundBits(x, p);
  let [[a, bb], [c, d]] = A;
  let [b1, b2] = b;
  if (Math.abs(c) > Math.abs(a)) {
    [a, bb, c, d] = [c, d, a, bb];
    [b1, b2] = [b2, b1];
  }
  const l = fl(c / a);
  const u22 = fl(d - fl(l * bb));
  const y2 = fl(b2 - fl(l * b1));
  const x2 = fl(y2 / u22);
  const x1 = fl(fl(b1 - fl(bb * x2)) / a);
  return [x1, x2];
}

/** Regla de Cramer, cada operación redondeada a p bits. */
export function solveCramer2(A: M2, b: Vec2, p: number): Vec2 {
  const fl = (x: number) => roundBits(x, p);
  const [[a, bb], [c, d]] = A;
  const det = fl(fl(a * d) - fl(bb * c));
  const x1 = fl(fl(fl(b[0] * d) - fl(bb * b[1])) / det);
  const x2 = fl(fl(fl(a * b[1]) - fl(c * b[0])) / det);
  return [x1, x2];
}

/** Valores singulares de una 2×2 (σ₁ ≥ σ₂). */
export function sv2(A: M2): [number, number] {
  const [[a, b], [c, d]] = A;
  const s = a * a + b * b + c * c + d * d;
  const det = Math.abs(a * d - b * c);
  const disc = Math.sqrt(Math.max(0, s * s - 4 * det * det));
  const s1 = Math.sqrt((s + disc) / 2);
  return [s1, s1 > 0 ? det / s1 : 0];
}

/* ------------------------------------------------------------------ */
/* Polinomio de Wilkinson                                              */
/* ------------------------------------------------------------------ */

export type Cx = [number, number];

/** q(z) = ∏(z − k) − ε z¹⁹ y su derivada, evaluados en forma de producto (sin pasar por los coeficientes). */
function wilkEval(z: Cx, eps: number): [Cx, Cx] {
  let pr = 1,
    pi = 0,
    dr = 0,
    di = 0;
  for (let k = 1; k <= 20; k++) {
    const ar = z[0] - k,
      ai = z[1];
    // dp = dp·(z−k) + p ; p = p·(z−k)
    const ndr = dr * ar - di * ai + pr;
    const ndi = dr * ai + di * ar + pi;
    const npr = pr * ar - pi * ai;
    const npi = pr * ai + pi * ar;
    dr = ndr;
    di = ndi;
    pr = npr;
    pi = npi;
  }
  // z^18 y z^19
  let zr = 1,
    zi = 0;
  for (let k = 0; k < 18; k++) {
    const t = zr * z[0] - zi * z[1];
    zi = zr * z[1] + zi * z[0];
    zr = t;
  }
  const z18: Cx = [zr, zi];
  const z19: Cx = [zr * z[0] - zi * z[1], zr * z[1] + zi * z[0]];
  return [
    [pr - eps * z19[0], pi - eps * z19[1]],
    [dr - 19 * eps * z18[0], di - 19 * eps * z18[1]],
  ];
}

const cdiv = (a: Cx, b: Cx): Cx => {
  const d = b[0] * b[0] + b[1] * b[1];
  return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};

/** Método de Aberth (Ehrlich) para las 20 raíces de ∏(x − k) − ε x¹⁹, partiendo de z0. */
export function wilkinsonRoots(eps: number, z0: Cx[], maxIter = 200): Cx[] {
  const z = z0.map((w) => [w[0], w[1]] as Cx);
  for (let it = 0; it < maxIter; it++) {
    let maxc = 0;
    for (let i = 0; i < 20; i++) {
      const [P, dP] = wilkEval(z[i], eps);
      if (P[0] === 0 && P[1] === 0) continue;
      const ratio = cdiv(P, dP);
      let sr = 0,
        si = 0;
      for (let j = 0; j < 20; j++) {
        if (j === i) continue;
        const inv = cdiv([1, 0], [z[i][0] - z[j][0], z[i][1] - z[j][1]]);
        sr += inv[0];
        si += inv[1];
      }
      // corr = ratio / (1 − ratio·s)
      const den: Cx = [1 - (ratio[0] * sr - ratio[1] * si), -(ratio[0] * si + ratio[1] * sr)];
      const corr = cdiv(ratio, den);
      if (!Number.isFinite(corr[0]) || !Number.isFinite(corr[1])) continue;
      z[i] = [z[i][0] - corr[0], z[i][1] - corr[1]];
      maxc = Math.max(maxc, Math.hypot(corr[0], corr[1]));
    }
    if (maxc < 1e-13) break;
  }
  return z;
}

/** Punto de partida: las raíces exactas con un pequeño empujón imaginario alterno (rompe la simetría real). */
export const wilkinsonStart = (): Cx[] => Array.from({ length: 20 }, (_, i) => [i + 1, i % 2 === 0 ? 0.01 : -0.01] as Cx);

/** p'(k) para p(x) = ∏(x − j): ∏_{j≠k}(k − j). */
export function wilkDeriv(k: number): number {
  let s = 1;
  for (let j = 1; j <= 20; j++) if (j !== k) s *= k - j;
  return s;
}

/* ------------------------------------------------------------------ */
/* Recurrencia I_n = 1 − n I_{n−1}                                     */
/* ------------------------------------------------------------------ */

/* Aritmética doble-doble mínima (Dekker, Knuth) para la referencia: un valor es hi + lo con |lo| ≤ ulp(hi)/2. */
type DD = [number, number];
const twoSum = (a: number, b: number): DD => {
  const s = a + b;
  const bb = s - a;
  return [s, a - (s - bb) + (b - bb)];
};
const SPLIT = 134217729; // 2^27 + 1
const twoProd = (a: number, b: number): DD => {
  const p = a * b;
  const ca = SPLIT * a;
  const ah = ca - (ca - a);
  const al = a - ah;
  const cb = SPLIT * b;
  const bh = cb - (cb - b);
  const bl = b - bh;
  return [p, ah * bh - p + ah * bl + al * bh + al * bl];
};
/** (1 − J) / n en doble-doble. */
function ddStep(J: DD, n: number): DD {
  const s = twoSum(1, -J[0]);
  const a: DD = twoSum(s[0], s[1] - J[1]);
  const q1 = a[0] / n;
  const p = twoProd(q1, n);
  const r = (a[0] - p[0] - p[1] + a[1]) / n;
  return twoSum(q1, r);
}

/**
 * Valores de referencia de I_n (n = 0..nMax) en doble-doble, por la recurrencia hacia atrás desde I_60 = 0 (el error
 * de partida queda dividido por 60!/25! > 10⁵⁶). Así se ve también el error de fl(1 − 1/e), menor que una ulp.
 */
export function recurrenceTruthDD(nMax: number): DD[] {
  let J: DD = [0, 0];
  const out: DD[] = Array.from({ length: nMax + 1 }, () => [0, 0] as DD);
  for (let n = 60; n >= 1; n--) {
    J = ddStep(J, n); // ahora J ≈ I_{n−1}
    if (n - 1 <= nMax) out[n - 1] = J;
  }
  return out;
}

/** Error de un valor en doble respecto a una referencia doble-doble. */
export const ddErr = (v: number, ref: DD) => v - ref[0] - ref[1];

/** Recurrencia hacia delante desde I_0 = fl(1 − 1/e) + δ. */
export function recurrenceForward(nMax: number, delta: number): number[] {
  const out = [1 - 1 / Math.E + delta];
  for (let n = 1; n <= nMax; n++) out.push(1 - n * out[n - 1]);
  return out;
}

/** Recurrencia hacia atrás desde I_N = start; devuelve I_0..I_nMax (NaN donde no se calcula). */
export function recurrenceBackward(nMax: number, N: number, start: number): number[] {
  const all: number[] = Array(N + 1).fill(NaN);
  all[N] = start;
  for (let n = N; n >= 1; n--) all[n - 1] = (1 - all[n]) / n;
  return Array.from({ length: nMax + 1 }, (_, i) => (i <= N ? all[i] : NaN));
}

/* ------------------------------------------------------------------ */
/* Matrices n×n: condición prescrita y algoritmos en float32           */
/* ------------------------------------------------------------------ */

export type Mat = number[][];
const f32 = Math.fround;

/** Matriz ortogonal aleatoria (QR de Householder de una gaussiana, en doble). */
function randomOrthogonal(n: number, R: ReturnType<typeof rng>): Mat {
  const G: Mat = Array.from({ length: n }, () => Array.from({ length: n }, () => R.normal()));
  // Q = H_1 H_2 ... H_{n−1}, acumulado aplicando los reflectores a la identidad
  const Q: Mat = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));
  const vs: number[][] = [];
  for (let k = 0; k < n - 1; k++) {
    const x = G.slice(k).map((row) => row[k]);
    const nx = Math.hypot(...x);
    const v = x.slice();
    v[0] += (x[0] >= 0 ? 1 : -1) * nx;
    const nv = Math.hypot(...v);
    for (let i = 0; i < v.length; i++) v[i] /= nv;
    vs.push(v);
    for (let j = k; j < n; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i - k] * G[i][j];
      for (let i = k; i < n; i++) G[i][j] -= 2 * v[i - k] * s;
    }
  }
  for (let k = vs.length - 1; k >= 0; k--) {
    const v = vs[k];
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k; i < n; i++) s += v[i - k] * Q[i][j];
      for (let i = k; i < n; i++) Q[i][j] -= 2 * v[i - k] * s;
    }
  }
  return Q;
}

/** A = U diag(s) Vᵀ con valores singulares logarítmicamente espaciados de 1 a 1/κ, redondeada a float32. */
export function matrixWithCond(n: number, kappa: number, seed: number): Mat {
  const R = rng(seed);
  const U = randomOrthogonal(n, R);
  const V = randomOrthogonal(n, R);
  const s = Array.from({ length: n }, (_, i) => kappa ** (-i / (n - 1)));
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => {
      let acc = 0;
      for (let k = 0; k < n; k++) acc += U[i][k] * s[k] * V[j][k];
      return f32(acc);
    }),
  );
}

/** Valores singulares por Jacobi de un lado (en doble), de mayor a menor. */
export function singularValues(A: Mat): number[] {
  const n = A.length;
  const W = A.map((r) => r.slice());
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let p = 0; p < n - 1; p++)
      for (let q = p + 1; q < n; q++) {
        let al = 0,
          be = 0,
          ga = 0;
        for (let i = 0; i < n; i++) {
          al += W[i][p] * W[i][p];
          be += W[i][q] * W[i][q];
          ga += W[i][p] * W[i][q];
        }
        if (Math.abs(ga) <= 1e-15 * Math.sqrt(al * be)) continue;
        off = Math.max(off, Math.abs(ga) / Math.sqrt(al * be));
        const zeta = (be - al) / (2 * ga);
        const t = Math.sign(zeta || 1) / (Math.abs(zeta) + Math.sqrt(1 + zeta * zeta));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = c * t;
        for (let i = 0; i < n; i++) {
          const wp = W[i][p],
            wq = W[i][q];
          W[i][p] = c * wp - s * wq;
          W[i][q] = s * wp + c * wq;
        }
      }
    if (off < 1e-15) break;
  }
  const sv = Array.from({ length: n }, (_, j) => Math.hypot(...W.map((r) => r[j])));
  return sv.sort((a, b) => b - a);
}

/** Eliminación gaussiana con pivoteo parcial; fl = Math.fround (float32 exacto) o identidad (doble). */
export function gepp(A: Mat, b: number[], fl: (x: number) => number): number[] {
  const n = A.length;
  const M = A.map((r) => r.slice());
  const y = b.slice();
  for (let k = 0; k < n; k++) {
    let piv = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[piv][k])) piv = i;
    if (piv !== k) {
      [M[k], M[piv]] = [M[piv], M[k]];
      [y[k], y[piv]] = [y[piv], y[k]];
    }
    for (let i = k + 1; i < n; i++) {
      const l = fl(M[i][k] / M[k][k]);
      for (let j = k + 1; j < n; j++) M[i][j] = fl(M[i][j] - fl(l * M[k][j]));
      y[i] = fl(y[i] - fl(l * y[k]));
    }
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = y[i];
    for (let j = i + 1; j < n; j++) s = fl(s - fl(M[i][j] * x[j]));
    x[i] = fl(s / M[i][i]);
  }
  return x;
}

/** x = A⁻¹ b formando la inversa en float32 (columnas por eliminación con pivoteo) y multiplicando. */
export function solveByInverse32(A: Mat, b: number[]): number[] {
  const n = A.length;
  const cols = Array.from({ length: n }, (_, j) => gepp(A, Array.from({ length: n }, (_, i) => (i === j ? 1 : 0)), f32));
  return Array.from({ length: n }, (_, i) => {
    let s = 0;
    for (let j = 0; j < n; j++) s = f32(s + f32(cols[j][i] * b[j]));
    return s;
  });
}

/** Ecuaciones normales AᵀA x = Aᵀb con Cholesky, todo en float32. Devuelve null si Cholesky falla. */
export function solveNormal32(A: Mat, b: number[]): number[] | null {
  const n = A.length;
  const C: Mat = Array.from({ length: n }, () => Array(n).fill(0));
  const d = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let k = 0; k < n; k++) s = f32(s + f32(A[k][i] * A[k][j]));
      C[i][j] = s;
    }
    let s = 0;
    for (let k = 0; k < n; k++) s = f32(s + f32(A[k][i] * b[k]));
    d[i] = s;
  }
  const L: Mat = Array.from({ length: n }, () => Array(n).fill(0));
  for (let j = 0; j < n; j++) {
    let s = C[j][j];
    for (let k = 0; k < j; k++) s = f32(s - f32(L[j][k] * L[j][k]));
    if (!(s > 0)) return null;
    L[j][j] = f32(Math.sqrt(s));
    for (let i = j + 1; i < n; i++) {
      let t = C[i][j];
      for (let k = 0; k < j; k++) t = f32(t - f32(L[i][k] * L[j][k]));
      L[i][j] = f32(t / L[j][j]);
    }
  }
  const z = Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    let s = d[i];
    for (let k = 0; k < i; k++) s = f32(s - f32(L[i][k] * z[k]));
    z[i] = f32(s / L[i][i]);
  }
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = z[i];
    for (let k = i + 1; k < n; k++) s = f32(s - f32(L[k][i] * x[k]));
    x[i] = f32(s / L[i][i]);
  }
  return x;
}

export const norm2v = (v: number[]) => Math.hypot(...v);

/** Error hacia atrás normwise de Rigal y Gaches en norma 2: ‖b − A x̂‖ / (‖A‖‖x̂‖ + ‖b‖), con ‖A‖₂ = σ₁. */
export function backwardError2(A: Mat, b: number[], x: number[], sigma1: number): number {
  const r = b.map((bi, i) => bi - A[i].reduce((s, a, j) => s + a * x[j], 0));
  return norm2v(r) / (sigma1 * norm2v(x) + norm2v(b));
}

export { f32 };
