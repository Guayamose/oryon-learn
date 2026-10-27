// Utilidades compartidas por los interactivos de m01-l12 (recurrencias).
import { createElement, type CSSProperties } from 'react';
import { usePlot, num, type Vec2 } from '@/widgets/kit';

/** Coordenada redondeada a centésimas (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻' };

/** Entero con separador de miles fino («12 345») y signo menos tipográfico. */
export function intFmt(x: number): string {
  const s = Math.round(Math.abs(x)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return x < 0 ? `−${s}` : s;
}

/** Número legible de cualquier tamaño: enteros pequeños tal cual, grandes como 1.23·10⁶. */
export function bigFmt(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : '−∞';
  const ax = Math.abs(x);
  if (ax === 0) return '0';
  if (ax < 1e5 && Math.abs(x - Math.round(x)) < 1e-9) return intFmt(x);
  if (ax >= 1e-2 && ax < 1e5) return num(x, ax >= 100 ? 1 : digits - 1);
  const e = Math.floor(Math.log10(ax));
  const m = x / 10 ** e;
  const exp = String(e)
    .split('')
    .map((ch) => SUP[ch])
    .join('');
  return `${num(m, digits - 1)}·10${exp}`;
}

/** Lo mismo en LaTeX. */
export function bigTex(x: number, digits = 3): string {
  if (!Number.isFinite(x)) return x > 0 ? '\\infty' : '-\\infty';
  const ax = Math.abs(x);
  if (ax === 0) return '0';
  if (ax < 1e5 && Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '\\,');
  if (ax >= 1e-2 && ax < 1e5) return num(x, ax >= 100 ? 1 : digits - 1).replace('−', '-');
  const e = Math.floor(Math.log10(ax));
  const m = x / 10 ** e;
  return `${num(m, digits - 1).replace('−', '-')}\\cdot 10^{${e}}`;
}

/** Número para LaTeX con decimales justos (sin ceros finales). */
export function tn(x: number, digits = 2): string {
  if (Math.abs(x) < 0.5 * 10 ** -digits) return '0';
  return x
    .toFixed(digits)
    .replace(/(\.\d*?)0+$/, '$1')
    .replace(/\.$/, '');
}

/* ------------------------------------------------------------------ */
/* Complejos                                                           */
/* ------------------------------------------------------------------ */

export type C = [number, number];
export const cabs = (z: C) => Math.hypot(z[0], z[1]);

export function cfmt(z: C, digits = 3): string {
  if (Math.abs(z[1]) < 1e-12) return num(z[0], digits);
  const re = Math.abs(z[0]) < 0.5 * 10 ** -digits ? '' : num(z[0], digits);
  const im = num(Math.abs(z[1]), digits);
  if (!re) return `${z[1] < 0 ? '−' : ''}${im}i`;
  return `${re} ${z[1] < 0 ? '−' : '+'} ${im}i`;
}

/** Raíces de x² − c₁x − c₂ (polinomio característico de a_n = c₁a_{n−1} + c₂a_{n−2}). */
export function charRoots(c1: number, c2: number): { kind: 'real' | 'double' | 'complex'; r1: C; r2: C } {
  const disc = c1 * c1 + 4 * c2;
  if (Math.abs(disc) < 1e-12) return { kind: 'double', r1: [c1 / 2, 0], r2: [c1 / 2, 0] };
  if (disc > 0) {
    const s = Math.sqrt(disc);
    // la de mayor módulo primero, sin cancelación
    const q = (c1 + (c1 >= 0 ? s : -s)) / 2;
    const other = q === 0 ? 0 : -c2 / q;
    const [a, b] = Math.abs(q) >= Math.abs(other) ? [q, other] : [other, q];
    return { kind: 'real', r1: [a, 0], r2: [b, 0] };
  }
  const s = Math.sqrt(-disc) / 2;
  return { kind: 'complex', r1: [c1 / 2, s], r2: [c1 / 2, -s] };
}

/** Términos a_0..a_N de a_n = c₁a_{n−1} + c₂a_{n−2}. */
export function iterate2(c1: number, c2: number, a0: number, a1: number, N: number): number[] {
  const a = [a0, a1];
  for (let n = 2; n <= N; n++) a.push(c1 * a[n - 1] + c2 * a[n - 2]);
  return a.slice(0, N + 1);
}

/* ------------------------------------------------------------------ */
/* Hanói                                                               */
/* ------------------------------------------------------------------ */

export interface Move {
  disc: number; // 1 = el más pequeño
  from: number; // 0, 1, 2
  to: number;
}

/** Movimientos de la solución recursiva óptima de A (0) a C (2). */
export function hanoiMoves(n: number): Move[] {
  const out: Move[] = [];
  const rec = (k: number, from: number, to: number, via: number) => {
    if (k === 0) return;
    rec(k - 1, from, via, to);
    out.push({ disc: k, from, to });
    rec(k - 1, via, to, from);
  };
  rec(n, 0, 2, 1);
  return out;
}

/** Pilas de discos (de abajo arriba) tras los m primeros movimientos. */
export function hanoiState(n: number, moves: Move[], m: number): number[][] {
  const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
  for (let i = 0; i < m; i++) {
    const mv = moves[i];
    pegs[mv.from].pop();
    pegs[mv.to].push(mv.disc);
  }
  return pegs;
}

/* ------------------------------------------------------------------ */
/* Texto dentro de un Plot                                             */
/* ------------------------------------------------------------------ */

export const svgText: CSSProperties = {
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
};

export function PlotText({ at, children, anchor = 'middle', offset = [0, 0], style }: { at: Vec2; children: string; anchor?: 'start' | 'middle' | 'end'; offset?: Vec2; style?: CSSProperties }) {
  const { sx, sy } = usePlot();
  return createElement(
    'text',
    {
      x: px(sx(at[0]) + offset[0]),
      y: px(sy(at[1]) + offset[1]),
      textAnchor: anchor,
      dominantBaseline: 'middle',
      style: { ...svgText, ...style },
    },
    children,
  );
}
