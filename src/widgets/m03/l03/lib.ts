import { createElement, type CSSProperties } from 'react';
import { usePlot, type Vec2 } from '@/widgets/kit';

/** Coordenada de píxel redondeada a centésimas (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/** Notación científica legible con signo menos tipográfico: 1.6e−12 → «1.6·10⁻¹²». */
const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) {
    const s = Number(x.toPrecision(digits + 1)).toString();
    return s.replace('-', '−');
  }
  const [m, e] = x.toExponential(digits - 1).split('e');
  const exp = String(Number(e))
    .split('')
    .map((c) => SUP[c] ?? c)
    .join('');
  return `${m.replace('-', '−')}·10${exp}`;
}

/**
 * Igual que sci, pero en TeX para lecturas con tex=true: los superíndices Unicode de la fuente monoespaciada
 * salen diminutos y el exponente apenas se lee.
 */
export function sciTex(x: number, digits = 2): string {
  if (Number.isNaN(x)) return '\\text{sin dato}';
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) return Number(x.toPrecision(digits + 1)).toString();
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m} \\cdot 10^{${Number(e)}}`;
}

/** Entero con los millares separados por un espacio fino (no por un punto, que se leería como decimal). */
export function int(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ').replace('-', '−');
}

/** Número con signo menos tipográfico y número fijo de decimales. */
export function fx(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const r = Number(x.toFixed(digits));
  const v = Object.is(r, -0) ? 0 : r;
  return v.toFixed(digits).replace('-', '−');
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
      style: { fill: 'var(--ink-2)', fontFamily: 'var(--font-sans)', fontSize: 12, fontWeight: 500, fontVariantNumeric: 'tabular-nums', ...style },
    },
    children,
  );
}

/* ------------------------------------------------------------------ */
/* Reordenación de series                                              */
/* ------------------------------------------------------------------ */

export type SeriesKind = 'conditional' | 'absolute';

/** k-ésimo término positivo (k ≥ 1) y valor absoluto del k-ésimo negativo de cada serie. */
export const posTerm = (kind: SeriesKind, k: number) => (kind === 'conditional' ? 1 / (2 * k - 1) : 1 / ((2 * k - 1) * (2 * k - 1)));
export const negTerm = (kind: SeriesKind, k: number) => (kind === 'conditional' ? 1 / (2 * k) : 1 / (4 * k * k));

/** Suma en el orden natural: ln 2 para la armónica alternada, π²/12 para Σ(−1)^{k+1}/k². */
export const naturalSum = (kind: SeriesKind) => (kind === 'conditional' ? Math.LN2 : (Math.PI * Math.PI) / 12);

export interface Rearranged {
  /** sumas parciales S₁..S_n */
  S: Float64Array;
  /** signo de cada término usado (+1 o −1) */
  sign: Int8Array;
  /** positivos y negativos usados hasta cada n */
  pos: Int32Array;
  neg: Int32Array;
  /** primer índice n (1-based) en que la suma parcial cruza el objetivo; 0 si nunca */
  firstCross: number;
}

/**
 * Reordena la serie. Estrategia voraz: si S ≤ T toma el siguiente positivo; si no, el siguiente negativo.
 * Estrategia por bloques: p positivos, q negativos, y vuelta a empezar.
 */
export function rearrange(kind: SeriesKind, n: number, strategy: { greedy: true; target: number } | { greedy: false; p: number; q: number }): Rearranged {
  const S = new Float64Array(n);
  const sign = new Int8Array(n);
  const pos = new Int32Array(n);
  const neg = new Int32Array(n);
  let s = 0;
  let ip = 0;
  let iq = 0;
  let firstCross = 0;
  const T = strategy.greedy ? strategy.target : 0;
  for (let i = 0; i < n; i++) {
    let usePos: boolean;
    if (strategy.greedy) usePos = s <= T;
    else {
      const block = strategy.p + strategy.q;
      usePos = i % block < strategy.p;
    }
    if (usePos) {
      ip += 1;
      s += posTerm(kind, ip);
      sign[i] = 1;
    } else {
      iq += 1;
      s -= negTerm(kind, iq);
      sign[i] = -1;
    }
    S[i] = s;
    pos[i] = ip;
    neg[i] = iq;
    if (strategy.greedy && !firstCross && i > 0 && sign[i] !== sign[i - 1]) firstCross = i;
  }
  return { S, sign, pos, neg, firstCross };
}

/* ------------------------------------------------------------------ */
/* Sucesiones de error                                                 */
/* ------------------------------------------------------------------ */

export const COS_FIXED = 0.7390851332151607;

/** Errores eₖ = |xₖ − x*| de Newton para √2 desde x₀ = 1, sin cancelación: eₖ₊₁ = eₖ² / (2xₖ). */
export function newtonErrors(K: number): number[] {
  const out: number[] = [];
  let e = Math.SQRT2 - 1;
  let x = 1;
  for (let k = 0; k <= K; k++) {
    out.push(e);
    const next = (e * e) / (2 * x);
    x = Math.SQRT2 + next;
    e = next;
  }
  return out;
}

/** Errores de xₖ₊₁ = cos xₖ desde x₀ = 1, sin cancelación: cos(x* + e) − cos x* = −2 sen(x* + e/2) sen(e/2). */
export function cosErrors(K: number): number[] {
  const out: number[] = [];
  let e = 1 - COS_FIXED;
  for (let k = 0; k <= K; k++) {
    out.push(Math.abs(e));
    e = -2 * Math.sin(COS_FIXED + e / 2) * Math.sin(e / 2);
  }
  return out;
}

/** Número en TeX: decimal si es moderado, «m \cdot 10^{e}» si no. */
export function texSci(x: number, digits = 2): string {
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 1e-3 && a < 1e4) return String(Number(x.toPrecision(digits)));
  const [m, e] = x.toExponential(digits - 1).split('e');
  return `${m} \\cdot 10^{${Number(e)}}`;
}
