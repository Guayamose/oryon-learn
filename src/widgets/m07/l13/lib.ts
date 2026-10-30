/*
  Utilidades compartidas por los interactivos de m07-l13 (máxima entropía y principio variacional de Gibbs).
  Logaritmos naturales salvo que el nombre diga «Bits». Convención 0 log 0 = 0.
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { r2, usePlot, type Vec2 } from '@/widgets/kit';

export const px = r2;
export const LN2 = Math.LN2;

/** Número con signo menos tipográfico, sin "−0" y con ∞. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** log Σ exp(a) estable: se resta el máximo. */
export function logsumexp(a: number[]): number {
  let m = -Infinity;
  for (const v of a) if (v > m) m = v;
  if (!Number.isFinite(m)) return m;
  let s = 0;
  for (const v of a) s += Math.exp(v - m);
  return m + Math.log(s);
}

/** Pesos logarítmicos w_x = log h(x) + λ·f(x). F tiene forma K × n (una fila por característica). */
export function logits(lam: number[], F: number[][], logh?: number[]): number[] {
  const n = F[0].length;
  const w = new Array(n).fill(0);
  for (let x = 0; x < n; x++) {
    let s = logh ? logh[x] : 0;
    for (let k = 0; k < lam.length; k++) s += lam[k] * F[k][x];
    w[x] = s;
  }
  return w;
}

/** Distribución de Gibbs p(x) ∝ h(x) exp(λ·f(x)). */
export function gibbs(lam: number[], F: number[][], logh?: number[]): number[] {
  const w = logits(lam, F, logh);
  const A = logsumexp(w);
  return w.map((v) => (Number.isFinite(v) ? Math.exp(v - A) : 0));
}

/** softmax(s / T) con T ≠ 0 (T < 0 favorece las puntuaciones bajas). */
export function softmaxT(s: number[], beta: number): number[] {
  return gibbs([beta], [s]);
}

export function entropy(p: number[]): number {
  let h = 0;
  for (const v of p) if (v > 0) h -= v * Math.log(v);
  return Math.max(0, h);
}
export const entropyBits = (p: number[]) => entropy(p) / LN2;

/** D(a‖b) en nats; ∞ si a no es absolutamente continua respecto a b. */
export function kl(a: number[], b: number[]): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] <= 0) continue;
    if (b[i] <= 0) return Infinity;
    s += a[i] * Math.log(a[i] / b[i]);
  }
  return Math.max(0, s);
}

export const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

/** Resuelve M x = b (M pequeña) por eliminación con pivoteo parcial; null si es (casi) singular. */
export function solve(M: number[][], b: number[]): number[] | null {
  const n = b.length;
  const A = M.map((row, i) => [...row, b[i]]);
  let scale = 0;
  for (const row of M) for (const v of row) scale = Math.max(scale, Math.abs(v));
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    if (Math.abs(A[piv][c]) <= 1e-13 * Math.max(1, scale)) return null;
    [A[c], A[piv]] = [A[piv], A[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k <= n; k++) A[r][k] -= f * A[c][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = A[r][n];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

export interface MaxentResult {
  lam: number[];
  p: number[];
  iters: number;
  ok: boolean;
}

/**
 * Máxima entropía con E_p[f_k] = μ_k (respecto a la medida de referencia h, si se da), por Newton amortiguado
 * sobre el dual g(λ) = log Z(λ) − λ·μ. Gradiente = momentos − μ; hessiana = covarianza de f.
 */
export function maxent(F: number[][], mu: number[], logh?: number[], lam0?: number[]): MaxentResult {
  const K = F.length;
  let lam = lam0 ? [...lam0] : new Array(K).fill(0);
  const dual = (l: number[]) => logsumexp(logits(l, F, logh)) - dot(l, mu);
  let p = gibbs(lam, F, logh);
  for (let it = 0; it < 120; it++) {
    const m = F.map((row) => dot(row, p));
    const g = m.map((v, k) => v - mu[k]);
    if (Math.hypot(...g) < 1e-11) return { lam, p, iters: it, ok: true };
    const C = F.map((ri, i) => F.map((rj, j) => dot(ri.map((v, x) => v * rj[x]), p) - m[i] * m[j] + (i === j ? 1e-12 : 0)));
    const d = solve(C, g);
    if (!d) return { lam, p, iters: it, ok: false };
    let t = 1;
    const g0 = dual(lam);
    const slope = dot(g, d);
    // holgura de redondeo: cerca del óptimo la mejora es menor que el error de coma flotante
    while (dual(lam.map((v, k) => v - t * d[k])) > g0 - 0.25 * t * slope + 1e-12 && t > 1e-10) t /= 2;
    lam = lam.map((v, k) => v - t * d[k]);
    p = gibbs(lam, F, logh);
  }
  const m = F.map((row) => dot(row, p));
  return { lam, p, iters: 120, ok: Math.hypot(...m.map((v, k) => v - mu[k])) < 1e-7 };
}

/**
 * Punto de {p ≥ 0, A p = b} cercano a y (conjuntos activos: se fijan a 0 las coordenadas que saldrían negativas).
 * Devuelve null si no encuentra ninguno factible.
 */
export function projectPolytope(y: number[], A: number[][], b: number[]): number[] | null {
  const n = y.length;
  const free = new Array(n).fill(true);
  for (let round = 0; round < n + 1; round++) {
    const idx = free.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
    if (idx.length < A.length) return null;
    const M = A.map((ri) => A.map((rj) => idx.reduce((s, x) => s + ri[x] * rj[x], 0)));
    const rhs = A.map((ri, k) => idx.reduce((s, x) => s + ri[x] * y[x], 0) - b[k]);
    const z = solve(M, rhs);
    if (!z) return null;
    const p = new Array(n).fill(0);
    for (const x of idx) p[x] = y[x] - A.reduce((s, row, k) => s + row[x] * z[k], 0);
    let worst = -1;
    let wv = -1e-10;
    for (const x of idx) if (p[x] < wv) {
      wv = p[x];
      worst = x;
    }
    if (worst < 0) {
      const q = p.map((v) => (v < 0 ? 0 : v));
      // comprobación final de las restricciones
      const err = A.reduce((s, row, k) => s + Math.abs(dot(row, q) - b[k]), 0);
      return err < 1e-7 ? q : null;
    }
    free[worst] = false;
  }
  return null;
}

/** Base ortonormal del núcleo de A (filas de A: restricciones lineales), por Gram-Schmidt. */
export function nullBasis(A: number[][], n: number): number[][] {
  const rows: number[][] = [];
  const push = (v: number[], into: number[][]) => {
    let w = [...v];
    for (const u of into) {
      const c = dot(w, u);
      w = w.map((x, i) => x - c * u[i]);
    }
    const nr = Math.hypot(...w);
    if (nr > 1e-9) {
      into.push(w.map((x) => x / nr));
      return true;
    }
    return false;
  };
  for (const a of A) push(a, rows);
  const basis: number[][] = [];
  for (let i = 0; i < n; i++) {
    const e = new Array(n).fill(0);
    e[i] = 1;
    const all = [...rows, ...basis];
    const before = all.length;
    push(e, all);
    if (all.length > before) basis.push(all[all.length - 1]);
  }
  return basis;
}

/** Muestras (casi) uniformes del politopo {p ≥ 0, A p = b} por hit-and-run desde un punto interior x0. */
export function hitAndRun(x0: number[], A: number[][], count: number, rand: { uniform: () => number; normal: () => number }, thin = 4): number[][] {
  const N = nullBasis(A, x0.length);
  if (N.length === 0) return [];
  let x = [...x0];
  const out: number[][] = [];
  for (let s = 0; s < count * thin; s++) {
    const g = N.map(() => rand.normal());
    const d = x.map((_, i) => N.reduce((acc, row, k) => acc + g[k] * row[i], 0));
    let lo = -Infinity;
    let hi = Infinity;
    for (let i = 0; i < x.length; i++) {
      if (d[i] > 1e-12) lo = Math.max(lo, -x[i] / d[i]);
      else if (d[i] < -1e-12) hi = Math.min(hi, -x[i] / d[i]);
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || hi <= lo) continue;
    const t = lo + (hi - lo) * rand.uniform();
    x = x.map((v, i) => Math.max(0, v + t * d[i]));
    if (s % thin === thin - 1) out.push(x);
  }
  return out;
}

/* ---------- símplex de 3 resultados ---------- */

export const H3 = Math.sqrt(3) / 2;
/** Barícentricas de (x, y) en el triángulo de vértices (0, 0), (1, 0), (1/2, √3/2). */
export function bary(x: number, y: number): [number, number, number] {
  const c = y / H3;
  const b = x - c / 2;
  return [1 - b - c, b, c];
}
export function fromBary(p: number[]): Vec2 {
  return [p[1] + p[2] / 2, p[2] * H3];
}

/* ---------- utilidades de React ---------- */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza sus hijos solo en el cliente (contenido aleatorio o con funciones trascendentes sensibles). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot>. */
export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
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

/** Título pequeño de un panel (admite $...$ a través de RichText en el componente que lo usa). */
export const panelTitleStyle: CSSProperties = {
  font: '600 0.78rem var(--font-sans)',
  color: 'var(--ink-2)',
  margin: '0.1rem 0 0.15rem 0.25rem',
};
