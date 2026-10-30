/*
  Utilidades compartidas por los interactivos de m06-l15 (métodos de coordenadas).
  Números, colores, texto SVG, cuadráticas 2D (escalera de coordenadas), cuadráticas de dimensión n
  (cíclico, aleatorio e importancia), el contraejemplo no suave y el lasso por coordenadas con caminos de λ.
*/
import { createElement, type CSSProperties } from 'react';
import { usePlot, rng, type Vec2 } from '@/widgets/kit';

/** Redondeo a centésimas para atributos SVG (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Un color por papel, el mismo en todas las figuras y en el texto de la lección. */
export const COL = {
  cd: 'var(--viz-2)', // descenso por coordenadas cíclico: naranja
  gd: 'var(--viz-1)', // descenso por gradiente: azul
  perm: 'var(--viz-3)', // aleatorio sin reemplazo: aguamarina
  unif: 'var(--viz-7)', // aleatorio uniforme: violeta
  imp: 'var(--viz-5)', // aleatorio por importancia: magenta
  cold: 'var(--viz-8)', // arranque en frío: rojo
  warm: 'var(--viz-3)', // arranque en caliente: aguamarina
  stuck: 'var(--viz-8)', // atascado
  min: 'var(--ink)',
  bound: 'var(--ink-3)',
  truth: 'var(--ink-2)',
};

/** Título pequeño de cada panel dentro de un interactivo. */
export const panelTitle: CSSProperties = {
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--ink-3)',
  letterSpacing: '0.02em',
  margin: '0 0 0.25rem 0.25rem',
};

/** Número con signo menos tipográfico y n decimales. */
export function f(v: number, n = 2): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : v < 0 ? '−∞' : 'n/d';
  const s = Math.abs(v) < 0.5 * 10 ** -n ? (0).toFixed(n) : v.toFixed(n);
  return s.startsWith('-') ? `−${s.slice(1)}` : s;
}

/** Notación científica compacta con exponente en superíndice. */
export function sci(v: number): string {
  if (!Number.isFinite(v)) return 'n/d';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 0.01 && a < 1000) return String(Number(v.toPrecision(3))).replace('-', '−');
  const e = Math.floor(Math.log10(a));
  const m = v / Math.pow(10, e);
  const sup = String(Math.abs(e)).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]);
  return `${String(Number(m.toPrecision(3))).replace('-', '−')}·10${e < 0 ? '⁻' : ''}${sup}`;
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({
  at,
  children,
  anchor = 'middle',
  offset = [0, 0],
  color,
  size = 12,
}: {
  at: Vec2;
  children: string;
  anchor?: 'start' | 'middle' | 'end';
  offset?: Vec2;
  color?: string;
  size?: number;
}) {
  const { sx, sy } = usePlot();
  const style: CSSProperties = {
    fill: color ?? 'var(--ink-2)',
    fontFamily: 'var(--font-sans)',
    fontSize: size,
    fontWeight: 600,
    fontVariantNumeric: 'tabular-nums',
    paintOrder: 'stroke',
    stroke: 'var(--viz-surface)',
    strokeWidth: 3,
    strokeLinejoin: 'round',
  };
  return createElement(
    'text',
    { x: px(sx(at[0]) + offset[0]), y: px(sy(at[1]) + offset[1]), textAnchor: anchor, dominantBaseline: 'middle', style },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Cuadrática 2D: f(x) = ½ xᵀ A x con A = R(θ) diag(L, L/κ) R(θ)ᵀ       */
/* ------------------------------------------------------------------ */

export type Sym2 = { a: number; b: number; d: number }; // [[a, b], [b, d]]

export function quad2(kappa: number, thetaDeg: number, L = 1): Sym2 {
  const t = (thetaDeg * Math.PI) / 180;
  const c = Math.cos(t);
  const s = Math.sin(t);
  const mu = L / kappa;
  return { a: L * c * c + mu * s * s, b: (L - mu) * s * c, d: L * s * s + mu * c * c };
}

export const fv2 = (A: Sym2, x: Vec2) => 0.5 * (A.a * x[0] * x[0] + 2 * A.b * x[0] * x[1] + A.d * x[1] * x[1]);

/** Coordenada normalizada: ρ² = b² / (a·d). 0 si los ejes están alineados, 1 en el límite mal condicionado. */
export const coupling2 = (A: Sym2) => (A.b * A.b) / (A.a * A.d);

/** Iterados del descenso por coordenadas exacto (x₁, x₂, x₁, ...): cada actualización minimiza f en una coordenada. */
export function cdRun2(A: Sym2, x0: Vec2, N: number): Vec2[] {
  const out: Vec2[] = [x0];
  let [x, y] = x0;
  for (let k = 0; k < N; k++) {
    if (k % 2 === 0) x = (-A.b * y) / A.a;
    else y = (-A.b * x) / A.d;
    out.push([x, y]);
  }
  return out;
}

/** Iterados del descenso por gradiente con paso 1/L, L = λmáx(A). */
export function gdRun2(A: Sym2, x0: Vec2, N: number): Vec2[] {
  const m = (A.a + A.d) / 2;
  const L = m + Math.hypot((A.a - A.d) / 2, A.b);
  const out: Vec2[] = [x0];
  let [x, y] = x0;
  for (let k = 0; k < N; k++) {
    const gx = A.a * x + A.b * y;
    const gy = A.b * x + A.d * y;
    x -= gx / L;
    y -= gy / L;
    out.push([x, y]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Cuadrática equicorrelada de dimensión n con escalas distintas        */
/* ------------------------------------------------------------------ */

export interface QuadN {
  n: number;
  A: Float64Array; // n×n por filas
  diag: Float64Array; // L_i = A_ii
  mu: number; // λmín(A)
  Lmax: number;
  S: number; // Σ L_i = tr A
}

/** Autovalor mínimo de una simétrica pequeña por rotaciones de Jacobi. */
export function minEigSym(A: Float64Array, n: number): number {
  const M = Float64Array.from(A);
  for (let sweep = 0; sweep < 60; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += M[i * n + j] * M[i * n + j];
    if (off < 1e-22) break;
    for (let p = 0; p < n - 1; p++) {
      for (let q = p + 1; q < n; q++) {
        const apq = M[p * n + q];
        if (Math.abs(apq) < 1e-300) continue;
        const theta = (M[q * n + q] - M[p * n + p]) / (2 * apq);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1);
        const s = t * c;
        for (let k = 0; k < n; k++) {
          const akp = M[k * n + p];
          const akq = M[k * n + q];
          M[k * n + p] = c * akp - s * akq;
          M[k * n + q] = s * akp + c * akq;
        }
        for (let k = 0; k < n; k++) {
          const apk = M[p * n + k];
          const aqk = M[q * n + k];
          M[p * n + k] = c * apk - s * aqk;
          M[q * n + k] = s * apk + c * aqk;
        }
      }
    }
  }
  let m = Infinity;
  for (let i = 0; i < n; i++) m = Math.min(m, M[i * n + i]);
  return m;
}

/** A = D^{1/2} C D^{1/2} con C equicorrelada (1 en la diagonal, ρ fuera) y D = L_i espaciadas en escala logarítmica. */
export function makeQuadN(n: number, rho: number, spread: number): QuadN {
  const A = new Float64Array(n * n);
  const d = Array.from({ length: n }, (_, i) => Math.round(Math.pow(spread, n === 1 ? 0 : i / (n - 1)) * 1e9) / 1e9); // redondeo: servidor y navegador dan los mismos bits
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) A[i * n + j] = Math.sqrt(d[i] * d[j]) * (i === j ? 1 : rho);
  const diag = Float64Array.from(d);
  return { n, A, diag, mu: minEigSym(A, n), Lmax: Math.max(...d), S: d.reduce((s, v) => s + v, 0) };
}

export type Order = 'cyc' | 'perm' | 'unif' | 'imp';

/** Una ejecución del descenso por coordenadas exacto (paso 1/L_i) sobre f = ½ xᵀAx. Devuelve f tras cada actualización. */
export function runQuadCD(q: QuadN, y0: number[], order: Order, K: number, seed: number): Float64Array {
  const { n, A, diag } = q;
  const x = Float64Array.from(y0, (v, i) => v / Math.sqrt(diag[i])); // el arranque se reescala con las unidades
  const g = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < n; j++) s += A[i * n + j] * x[j];
    g[i] = s;
  }
  let fv = 0;
  for (let i = 0; i < n; i++) fv += 0.5 * x[i] * g[i];
  const out = new Float64Array(K + 1);
  out[0] = fv;
  const R = rng(seed);
  const cum = new Float64Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    acc += diag[i];
    cum[i] = acc;
  }
  let perm = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < K; k++) {
    let i: number;
    if (order === 'cyc') i = k % n;
    else if (order === 'perm') {
      if (k % n === 0) {
        perm = Array.from({ length: n }, (_, j) => j);
        for (let j = n - 1; j > 0; j--) {
          const m = Math.floor(R.uniform() * (j + 1));
          [perm[j], perm[m]] = [perm[m], perm[j]];
        }
      }
      i = perm[k % n];
    } else if (order === 'unif') i = Math.min(n - 1, Math.floor(R.uniform() * n));
    else {
      const u = R.uniform() * acc;
      i = 0;
      while (i < n - 1 && cum[i] < u) i++;
    }
    const t = -g[i] / diag[i];
    fv -= (g[i] * g[i]) / (2 * diag[i]);
    x[i] += t;
    for (let j = 0; j < n; j++) g[j] += t * A[j * n + i];
    out[k + 1] = Math.max(fv, 0);
  }
  return out;
}

/** Media de R ejecuciones (esperanza empírica de f) o una sola si el orden es determinista. */
export function expectedQuadCD(q: QuadN, y0: number[], order: Order, K: number, R: number, seed: number): Float64Array {
  if (order === 'cyc') return runQuadCD(q, y0, order, K, seed);
  const acc = new Float64Array(K + 1);
  for (let r = 0; r < R; r++) {
    const o = runQuadCD(q, y0, order, K, seed * 1009 + r * 7919 + 1);
    for (let k = 0; k <= K; k++) acc[k] += o[k] / R;
  }
  return acc;
}

/** Tasa media por actualización: pendiente de log f entre los puntos k0 y k1. */
export function ratePerUpdate(h: ArrayLike<number>, k0: number, k1: number): number {
  const a = Math.log(Math.max(h[k0], 1e-300));
  const b = Math.log(Math.max(h[k1], 1e-300));
  return Math.exp((b - a) / (k1 - k0));
}

/* ------------------------------------------------------------------ */
/* El contraejemplo no suave y su variante separable                    */
/* ------------------------------------------------------------------ */

export type NSKind = 'coupled' | 'separable';

/** f(x, y) = |x − y| + ((x + y)/2 − 2)²   o   |x| + |y| + ((x + y)/2 − 2)². */
export function fNS(kind: NSKind, x: number, y: number): number {
  const q = (x + y) / 2 - 2;
  return (kind === 'coupled' ? Math.abs(x - y) : Math.abs(x) + Math.abs(y)) + q * q;
}

/** Minimizador exacto de f(·, y) (kind 'x') o de f(x, ·) (kind 'y'); por simetría la fórmula es la misma. */
export function argminAxis(kind: NSKind, other: number): number {
  if (kind === 'coupled') {
    // h(s) = |s − o| + ((s + o)/2 − 2)²
    if (other < 1) return 2 - other;
    if (other > 3) return 6 - other;
    return other;
  }
  // h(s) = |s| + ((s + o)/2 − 2)². Para s > 0 la derivada 1 + (s + o)/2 − 2 se anula en s = 2 − o;
  // para s < 0, −1 + (s + o)/2 − 2 se anula en s = 6 − o. Si ninguna es válida, el mínimo está en el vértice s = 0.
  const sPos = 2 - other;
  if (sPos > 0) return sPos;
  const sNeg = 6 - other;
  if (sNeg < 0) return sNeg;
  return 0;
}

/** Iterados del descenso por coordenadas exacto cíclico (x, luego y) sobre f. */
export function cdRunNS(kind: NSKind, p0: Vec2, N: number): Vec2[] {
  const out: Vec2[] = [p0];
  let [x, y] = p0;
  for (let k = 0; k < N; k++) {
    if (k % 2 === 0) x = argminAxis(kind, y);
    else y = argminAxis(kind, x);
    out.push([x, y]);
  }
  return out;
}

/** Derivada direccional lateral de f en p según d (unitaria o no), por diferencias de un solo lado con h pequeño. */
export function dirDeriv(kind: NSKind, p: Vec2, d: Vec2): number {
  const h = 1e-6;
  return (fNS(kind, p[0] + h * d[0], p[1] + h * d[1]) - fNS(kind, p[0], p[1])) / h;
}

/* ------------------------------------------------------------------ */
/* Lasso por coordenadas: F(w) = (1/2n)‖y − Xw‖² + λ‖w‖₁                */
/* ------------------------------------------------------------------ */

export interface LassoData {
  n: number;
  p: number;
  X: Float64Array[]; // columnas, cada una con ‖X_j‖² = n
  y: Float64Array;
  w0: number[]; // coeficientes verdaderos
  lamMax: number;
  yy: number; // ‖y‖²/(2n), escala para el criterio relativo
}

export function makeLassoData(rho: number, seed = 5, n = 60, p = 12): LassoData {
  const R = rng(seed);
  const common = Array.from({ length: n }, () => R.normal());
  const X: Float64Array[] = [];
  for (let j = 0; j < p; j++) {
    const col = new Float64Array(n);
    for (let i = 0; i < n; i++) col[i] = Math.sqrt(1 - rho) * R.normal() + Math.sqrt(rho) * common[i];
    let m = 0;
    for (let i = 0; i < n; i++) m += col[i] / n;
    let v = 0;
    for (let i = 0; i < n; i++) {
      col[i] -= m;
      v += (col[i] * col[i]) / n;
    }
    const s = Math.sqrt(v);
    for (let i = 0; i < n; i++) col[i] /= s;
    X.push(col);
  }
  const w0 = new Array(p).fill(0);
  [0, 3, 6, 9].forEach((j, i) => (w0[j] = [3, -2, 1.5, 1][i]));
  const y = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < p; j++) s += w0[j] * X[j][i];
    y[i] = s + R.normal();
  }
  let m = 0;
  for (let i = 0; i < n; i++) m += y[i] / n;
  let yy = 0;
  for (let i = 0; i < n; i++) {
    y[i] -= m;
    yy += y[i] * y[i];
  }
  let lamMax = 0;
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[j][i] * y[i];
    lamMax = Math.max(lamMax, Math.abs(s) / n);
  }
  return { n, p, X, y, w0, lamMax, yy: yy / (2 * n) };
}

/** Brecha de dualidad del lasso en w con el punto dual factible θ = s·r. */
export function lassoGap(d: LassoData, w: Float64Array, r: Float64Array, lam: number): number {
  const { n, p, X, y } = d;
  let corr = 0;
  for (let j = 0; j < p; j++) {
    let s = 0;
    for (let i = 0; i < n; i++) s += X[j][i] * r[i];
    corr = Math.max(corr, Math.abs(s));
  }
  const sc = Math.min(1, (n * lam) / Math.max(corr, 1e-300));
  let rr = 0;
  let yy = 0;
  let yt = 0;
  for (let i = 0; i < n; i++) {
    rr += r[i] * r[i];
    yy += y[i] * y[i];
    const e = y[i] - sc * r[i];
    yt += e * e;
  }
  let l1 = 0;
  for (let j = 0; j < p; j++) l1 += Math.abs(w[j]);
  return rr / (2 * n) + lam * l1 - (yy - yt) / (2 * n);
}

export const soft = (v: number, t: number) => (v > t ? v - t : v < -t ? v + t : 0);

export interface CDSolve {
  w: Float64Array;
  passes: number;
  /** brecha relativa tras cada pasada (la posición 0 es antes de empezar) */
  gaps: number[];
}

/** Descenso por coordenadas cíclico con residuo incremental; para cuando la brecha relativa baja de tol. */
export function cdLasso(d: LassoData, lam: number, w0: Float64Array | null, tol: number, maxPasses = 3000): CDSolve {
  const { n, p, X, y } = d;
  const w = w0 ? Float64Array.from(w0) : new Float64Array(p);
  const r = Float64Array.from(y);
  for (let j = 0; j < p; j++) {
    if (w[j] !== 0) for (let i = 0; i < n; i++) r[i] -= w[j] * X[j][i];
  }
  const gaps = [lassoGap(d, w, r, lam) / d.yy];
  let passes = 0;
  if (gaps[0] <= tol) return { w, passes: 0, gaps };
  while (passes < maxPasses) {
    for (let j = 0; j < p; j++) {
      const xj = X[j];
      let s = 0;
      for (let i = 0; i < n; i++) s += xj[i] * r[i];
      const old = w[j];
      const nw = soft(s / n + old, lam);
      if (nw !== old) {
        const dl = nw - old;
        for (let i = 0; i < n; i++) r[i] -= dl * xj[i];
        w[j] = nw;
      }
    }
    passes++;
    const g = lassoGap(d, w, r, lam) / d.yy;
    gaps.push(g);
    if (g <= tol) break;
  }
  return { w, passes, gaps };
}

export interface LassoPath {
  lams: number[];
  W: Float64Array[]; // solución en cada λ (con arranque en caliente)
  cold: number[]; // pasadas desde cero
  warm: number[]; // pasadas con arranque en caliente
}

/** Camino logarítmico de K valores de λ desde λ_max hasta λ_max·ratio, con y sin arranque en caliente. */
export function lassoPath(d: LassoData, K: number, ratio: number, tol: number, maxPasses = 3000): LassoPath {
  const lams: number[] = [];
  for (let k = 0; k < K; k++) lams.push(d.lamMax * Math.pow(ratio, k / (K - 1)));
  const W: Float64Array[] = [];
  const cold: number[] = [];
  const warm: number[] = [];
  let prev: Float64Array | null = null;
  for (const lam of lams) {
    const c = cdLasso(d, lam, null, tol, maxPasses);
    const w = cdLasso(d, lam, prev, tol, maxPasses);
    cold.push(c.passes);
    warm.push(w.passes);
    W.push(w.w);
    prev = w.w;
  }
  return { lams, W, cold, warm };
}
