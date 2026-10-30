/*
  Utilidades compartidas por los interactivos de m07-l16 (método de tipos, Sanov y contrastes).
  Salvo que se diga otra cosa, todo en bits (logaritmo en base 2).
*/
import { createElement, Fragment, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { r2, usePlot, type Vec2 } from '@/widgets/kit';

export const px = r2;
export const LN2 = Math.LN2;
export const log2 = (x: number) => Math.log(x) / LN2;

/** Número con signo menos tipográfico, sin "−0" y con ∞ para los infinitos. */
export function num(x: number, digits = 2): string {
  if (Number.isNaN(x)) return 'n/d';
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const s = (Object.is(r, -0) || Math.abs(r) < 0.5 * 10 ** -digits ? 0 : r).toFixed(digits);
  return s.replace('-', '−');
}

/** Notación científica compacta para probabilidades minúsculas: 3.9·10⁻⁵, o 2^−1234 si no cabe en un double. */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function sci(log2p: number, digits = 2): string {
  if (!Number.isFinite(log2p)) return log2p < 0 ? '0' : '∞';
  const l10 = log2p * Math.log10(2);
  if (l10 > -3) return String(Number((2 ** log2p).toPrecision(digits + 1)));
  const e = Math.floor(l10);
  const m = 10 ** (l10 - e);
  const mm = Number(m.toFixed(digits - 1));
  const [mant, ex] = mm >= 10 ? [1, e + 1] : [mm, e];
  return `${mant.toFixed(digits - 1)}·10${String(ex).split('').map((c) => SUP[c] ?? c).join('')}`;
}

/** D(p‖q) en bits; Infinity si p no es absolutamente continua respecto a q. */
export function klBits(p: number[], q: number[]): number {
  let s = 0;
  for (let i = 0; i < p.length; i++) {
    if (p[i] <= 0) continue;
    if (q[i] <= 0) return Infinity;
    s += p[i] * log2(p[i] / q[i]);
  }
  return Math.max(0, s);
}

export function entBits(p: number[]): number {
  let s = 0;
  for (const x of p) if (x > 0) s -= x * log2(x);
  return s;
}

/* ------------------------------------------------------------------ */
/* Factoriales y combinatoria en escala logarítmica                    */
/* ------------------------------------------------------------------ */

const LNF: number[] = [0];
/** ln k! exacto por suma acumulada (tabla perezosa). */
export function lnFact(k: number): number {
  for (let i = LNF.length; i <= k; i++) LNF[i] = LNF[i - 1] + Math.log(i);
  return LNF[k];
}

/** log2 del coeficiente multinomial n! / (k1! k2! ...). */
export function log2Multinom(counts: number[]): number {
  const n = counts.reduce((a, b) => a + b, 0);
  let s = lnFact(n);
  for (const k of counts) s -= lnFact(k);
  return s / LN2;
}

/** log2 Qⁿ(T(P)) para el tipo de recuentos `counts`. */
export function log2TypeClassProb(counts: number[], q: number[]): number {
  let s = log2Multinom(counts);
  for (let i = 0; i < counts.length; i++) {
    if (counts[i] === 0) continue;
    if (q[i] <= 0) return -Infinity;
    s += counts[i] * log2(q[i]);
  }
  return s;
}

/** log2(Σ 2^{a_i}) estable. */
export function log2SumExp2(a: number[]): number {
  let m = -Infinity;
  for (const x of a) if (x > m) m = x;
  if (!Number.isFinite(m)) return -Infinity;
  let s = 0;
  for (const x of a) s += 2 ** (x - m);
  return m + log2(s);
}

/* ------------------------------------------------------------------ */
/* Inclinación exponencial (I-proyección sobre un semiespacio)          */
/* ------------------------------------------------------------------ */

/** Q_λ(a) ∝ Q(a) e^{λ g(a)} (λ en nats). */
export function tilt(q: number[], g: number[], lam: number): number[] {
  const m = Math.max(...g.map((x, i) => (q[i] > 0 ? lam * x : -Infinity)));
  const w = q.map((x, i) => (x > 0 ? x * Math.exp(lam * g[i] - m) : 0));
  const s = w.reduce((a, b) => a + b, 0);
  return w.map((x) => x / s);
}

export const meanOf = (p: number[], g: number[]) => p.reduce((s, x, i) => s + x * g[i], 0);

/**
 * I-proyección de Q sobre {P : E_P[g] ≥ α}: si Q ya cumple la restricción es Q; si no, la inclinación Q_λ con
 * λ ≥ 0 y E_{Q_λ}[g] = α (bisección: la media es creciente en λ). Devuelve null si α supera el máximo alcanzable.
 */
export function iProjection(q: number[], g: number[], alpha: number): { p: number[]; lam: number } | null {
  if (meanOf(q, g) >= alpha) return { p: q.slice(), lam: 0 };
  const gmax = Math.max(...g.filter((_, i) => q[i] > 0));
  if (alpha > gmax + 1e-12) return null;
  if (alpha >= gmax - 1e-9) {
    const p = q.map((x, i) => (x > 0 && g[i] === gmax ? x : 0));
    const s = p.reduce((a, b) => a + b, 0);
    return { p: p.map((x) => x / s), lam: Infinity };
  }
  let lo = 0;
  let hi = 1;
  while (meanOf(tilt(q, g, hi), g) < alpha && hi < 1e4) hi *= 2;
  for (let it = 0; it < 80; it++) {
    const mid = (lo + hi) / 2;
    if (meanOf(tilt(q, g, mid), g) < alpha) lo = mid;
    else hi = mid;
  }
  const lam = (lo + hi) / 2;
  return { p: tilt(q, g, lam), lam };
}

/* ------------------------------------------------------------------ */
/* Símplex de 3 símbolos                                               */
/* ------------------------------------------------------------------ */

export const H3 = Math.sqrt(3) / 2;
/** Vértices: símbolo 1 abajo a la izquierda, símbolo 2 abajo a la derecha, símbolo 3 arriba. */
export function bary(x: number, y: number): [number, number, number] {
  const c = y / H3;
  const b = x - c / 2;
  return [1 - b - c, b, c];
}
export function fromBary(p: number[]): Vec2 {
  return [p[1] + p[2] / 2, p[2] * H3];
}
export function clampSimplex(b: number[]): number[] {
  const c = b.map((x) => Math.max(0, x));
  const s = c.reduce((a, x) => a + x, 0);
  return s > 0 ? c.map((x) => x / s) : [1 / 3, 1 / 3, 1 / 3];
}
/** Proyecta un punto del plano a una distribución con todas las masas ≥ m (para arrastrar Q sin tocar los bordes). */
export function toInterior(pt: Vec2, m = 0.03): number[] {
  const b = clampSimplex(bary(pt[0], pt[1])).map((x) => Math.max(m, x));
  const s = b.reduce((a, x) => a + x, 0);
  return b.map((x) => x / s);
}

/* ------------------------------------------------------------------ */
/* Pequeñas piezas de interfaz                                         */
/* ------------------------------------------------------------------ */

export function useMounted(): boolean {
  const [m, setM] = useState(false);
  useEffect(() => setM(true), []);
  return m;
}

/** Renderiza a los hijos solo en el cliente (cálculos que podrían diferir del servidor). */
export function ClientOnly({ children, minHeight = 0 }: { children: ReactNode; minHeight?: number }) {
  const mounted = useMounted();
  return mounted ? createElement(Fragment, null, children) : createElement('div', { style: { minHeight } });
}

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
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

/** Rampa secuencial por bandas: índice de banda de v según umbrales crecientes. */
export function bandIndex(v: number, levels: number[]): number {
  let i = 0;
  while (i < levels.length && v >= levels[i]) i++;
  return i; // 0 = por debajo del primer umbral
}
export const seqColor = (i: number) => (i <= 0 ? 'var(--viz-surface)' : `var(--seq-${Math.min(7, i) * 100})`);
