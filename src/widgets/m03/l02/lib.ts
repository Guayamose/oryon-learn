import { createElement, type CSSProperties } from 'react';
import { usePlot, r2, type Vec2 } from '@/widgets/kit';

/*
  Utilidades compartidas por los interactivos de m03-l02 (integral de Riemann, teorema fundamental,
  integrales impropias e integral de Riemann-Stieltjes).
*/

/* ------------------------------------------------------------------ */
/* SVG dentro de un Plot                                               */
/* ------------------------------------------------------------------ */

/** Texto SVG en coordenadas matemáticas dentro de un <Plot> (tinta, no color de serie). */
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

export interface RectSpec {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/**
 * Rectángulos en coordenadas matemáticas (sumas de Darboux, tiras, barras). Un solo <path> por capa: con 128
 * rectángulos sigue siendo un nodo, y las coordenadas se redondean a centésimas para no romper la hidratación.
 */
export function Rects({ rects, fill, fillOpacity = 0.2, stroke, strokeWidth = 1, strokeOpacity = 1 }: { rects: RectSpec[]; fill: string; fillOpacity?: number; stroke?: string; strokeWidth?: number; strokeOpacity?: number }) {
  const { sx, sy } = usePlot();
  let d = '';
  for (const r of rects) {
    const a = r2(sx(r.x0));
    const b = r2(sx(r.x1));
    const t = r2(sy(Math.max(r.y0, r.y1)));
    const u = r2(sy(Math.min(r.y0, r.y1)));
    if (b - a <= 0) continue;
    d += `M${a} ${u}H${b}V${t}H${a}Z`;
  }
  if (!d) return null;
  return createElement('path', {
    d,
    fill,
    fillOpacity,
    stroke: stroke ?? 'none',
    strokeWidth,
    strokeOpacity,
    strokeLinejoin: 'round',
    vectorEffect: 'non-scaling-stroke',
  });
}

/** Puntos sueltos (por ejemplo, la función de Thomae) en un único <path> de círculos. */
export function Dots({ points, r = 2.5, color, opacity = 1 }: { points: { at: Vec2; r?: number }[]; r?: number; color: string; opacity?: number }) {
  const { sx, sy } = usePlot();
  let d = '';
  for (const p of points) {
    const cx = r2(sx(p.at[0]));
    const cy = r2(sy(p.at[1]));
    const rr = r2(p.r ?? r);
    d += `M${r2(cx - rr)} ${cy}a${rr} ${rr} 0 1 0 ${r2(2 * rr)} 0a${rr} ${rr} 0 1 0 ${r2(-2 * rr)} 0`;
  }
  return createElement('path', { d, fill: color, fillOpacity: opacity, stroke: 'none' });
}

/* ------------------------------------------------------------------ */
/* Funciones especiales                                                */
/* ------------------------------------------------------------------ */

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

/** log Γ(x) para x > 0 (aproximación de Lanczos, g = 7: unas 15 cifras). */
export function lnGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lnGamma(1 - x);
  const z = x - 1;
  let a = LANCZOS[0];
  const t = z + 7.5;
  for (let i = 1; i < 9; i++) a += LANCZOS[i] / (z + i);
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(a);
}

export const gammaFn = (x: number) => Math.exp(lnGamma(x));

/** Densidad de la t de Student con ν grados de libertad (ν = 1 es la de Cauchy). */
export function studentPdf(x: number, nu: number): number {
  const c = Math.exp(lnGamma((nu + 1) / 2) - lnGamma(nu / 2)) / Math.sqrt(nu * Math.PI);
  return c * Math.pow(1 + (x * x) / nu, -(nu + 1) / 2);
}

export const normalPdf = (x: number) => Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);

/** E|T|^k para T ~ t_ν con ν > k; si ν ≤ k el momento es infinito. */
export function studentAbsMoment(k: number, nu: number): number {
  if (nu <= k) return Infinity;
  return Math.pow(nu, k / 2) * Math.exp(lnGamma((k + 1) / 2) + lnGamma((nu - k) / 2) - lnGamma(nu / 2)) / Math.sqrt(Math.PI);
}

/** E|Z|^k para Z ~ N(0, 1). */
export const normalAbsMoment = (k: number) => (Math.pow(2, k / 2) * Math.exp(lnGamma((k + 1) / 2))) / Math.sqrt(Math.PI);

/**
 * Integral acumulada G(R) = ∫₀^R g(x) dx en una malla mixta: uniforme en [0, 1] y geométrica en [1, Rmax].
 * Devuelve pares [R, G(R)] para los R ≥ 1 de la malla (regla de Simpson por tramos).
 */
export function cumulativeFromZero(g: (x: number) => number, Rmax: number, perDecade = 60): [number, number][] {
  const simpson = (a: number, b: number) => ((b - a) / 6) * (g(a) + 4 * g((a + b) / 2) + g(b));
  let acc = 0;
  const n0 = 200;
  for (let i = 0; i < n0; i++) acc += simpson(i / n0, (i + 1) / n0);
  const out: [number, number][] = [[1, acc]];
  const decades = Math.log10(Rmax);
  const n = Math.ceil(decades * perDecade);
  let prev = 1;
  for (let i = 1; i <= n; i++) {
    const x = Math.pow(10, (decades * i) / n);
    // dos subtramos de Simpson por paso geométrico
    const mid = Math.sqrt(prev * x);
    acc += simpson(prev, mid) + simpson(mid, x);
    out.push([x, acc]);
    prev = x;
  }
  return out;
}

/** Interpola linealmente en log R una tabla [R, valor] creciente en R. */
export function lookupLog(table: [number, number][], R: number): number {
  if (R <= table[0][0]) return table[0][1];
  const lr = Math.log(R);
  for (let i = 1; i < table.length; i++) {
    if (table[i][0] >= R) {
      const a = Math.log(table[i - 1][0]);
      const b = Math.log(table[i][0]);
      const t = (lr - a) / (b - a);
      return table[i - 1][1] + t * (table[i][1] - table[i - 1][1]);
    }
  }
  return table[table.length - 1][1];
}

/** Formato de potencias de diez para las lecturas: 10^k con k entero o un número legible. */
export function fmtPow10(logv: number): string {
  const v = Math.pow(10, logv);
  if (Math.abs(logv - Math.round(logv)) < 1e-9) {
    const k = Math.round(logv);
    if (k <= 3) return String(10 ** k);
    return `10^${k}`;
  }
  if (v < 1e4) return String(Math.round(v));
  const e = Math.floor(logv);
  return `${(v / 10 ** e).toFixed(1)}·10^${e}`;
}

/** Superíndices Unicode para lecturas de texto plano. */
export function supNum(s: string): string {
  const map: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '−': '⁻' };
  return s.replace(/\^(−?-?\d+)/g, (_m, g: string) => g.split('').map((c) => map[c] ?? c).join(''));
}
