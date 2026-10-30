/*
  Utilidades compartidas por los interactivos de m06-l17 (penalizaciones, Lagrangiano aumentado y ADMM).
  Álgebra 2×2 mínima, operadores proximales sencillos, formato de números pequeños y escalas logarítmicas.
*/
import type { Mat2, Vec2 } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** Número con signo menos tipográfico; notación científica compacta si es muy pequeño o muy grande. */
export function sci(x: number, digits = 2): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'NaN';
  const a = Math.abs(x);
  if (a === 0) return '0';
  let s: string;
  if (a < 1e-2 || a >= 1e5) {
    const [m, e] = x.toExponential(Math.max(0, digits - 1)).split('e');
    s = `${m}·10${sup(Number(e))}`;
  } else s = String(Number(x.toPrecision(digits + 1)));
  return s.replace(/-/g, '−');
}

const SUP: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' };
const sup = (n: number) => String(n).split('').map((c) => SUP[c] ?? c).join('');

/** Igual que sci pero en LaTeX: 1.2 \cdot 10^{-6}. */
export function texSci(x: number, digits = 2): string {
  const a = Math.abs(x);
  if (!Number.isFinite(x) || a === 0) return '0';
  if (a < 1e-2 || a >= 1e4) {
    const [m, e] = x.toExponential(Math.max(0, digits - 1)).split('e');
    return `${m} \\cdot 10^{${Number(e)}}`;
  }
  return String(Number(x.toPrecision(digits + 1)));
}

/** Formato de ρ: 0.1, 1, 12, 1000, 1.2·10⁴. */
export function fmtRho(r: number): string {
  if (r >= 1e4) return sci(r, 2);
  if (r >= 100) return String(Math.round(r));
  if (r >= 10) return r.toFixed(1).replace(/\.0$/, '');
  if (r >= 1) return r.toFixed(2).replace(/0$/, '').replace(/\.$/, '');
  return r.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

/** Coordenada de píxel redondeada a centésimas (evita avisos de hidratación). */
export const px = (x: number) => Math.round(x * 100) / 100;

/* ------------------------------------------------------------------ */
/* Álgebra 2×2                                                         */
/* ------------------------------------------------------------------ */

export const mv = (m: Mat2, v: Vec2): Vec2 => [m[0][0] * v[0] + m[0][1] * v[1], m[1][0] * v[0] + m[1][1] * v[1]];
export const add = (a: Vec2, b: Vec2): Vec2 => [a[0] + b[0], a[1] + b[1]];
export const sub = (a: Vec2, b: Vec2): Vec2 => [a[0] - b[0], a[1] - b[1]];
export const scl = (a: Vec2, s: number): Vec2 => [a[0] * s, a[1] * s];
export const dot = (a: Vec2, b: Vec2) => a[0] * b[0] + a[1] * b[1];
export const nrm = (a: Vec2) => Math.hypot(a[0], a[1]);

/** Resuelve M x = r para una 2×2. */
export function solve2(m: Mat2, r: Vec2): Vec2 {
  const det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  return [(m[1][1] * r[0] - m[0][1] * r[1]) / det, (m[0][0] * r[1] - m[1][0] * r[0]) / det];
}

/** Autovalores y autovectores de una 2×2 simétrica (λ₁ ≤ λ₂). */
export function eigSym(m: Mat2): { l1: number; l2: number; v1: Vec2; v2: Vec2 } {
  const a = m[0][0];
  const b = m[0][1];
  const d = m[1][1];
  const t = (a + d) / 2;
  const s = Math.hypot((a - d) / 2, b);
  const l1 = t - s;
  const l2 = t + s;
  // autovector de l2: (b, l2 − a) o (l2 − d, b)
  let v2: Vec2 = Math.abs(b) > 1e-14 ? [b, l2 - a] : a >= d ? [1, 0] : [0, 1];
  const n2 = nrm(v2);
  v2 = [v2[0] / n2, v2[1] / n2];
  const v1: Vec2 = [-v2[1], v2[0]];
  return { l1, l2, v1, v2 };
}

/* ------------------------------------------------------------------ */
/* Proximales                                                          */
/* ------------------------------------------------------------------ */

export const soft = (v: number, t: number) => Math.sign(v) * Math.max(Math.abs(v) - t, 0);
export const clip = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/* ------------------------------------------------------------------ */
/* Escalas                                                             */
/* ------------------------------------------------------------------ */

export const logspace = (a: number, b: number, n: number) => Array.from({ length: n }, (_, i) => 10 ** (a + ((b - a) * i) / (n - 1)));

/** Recorta para la escala logarítmica de un gráfico: nunca 0 ni negativo. */
export const floorLog = (v: number, floor = 1e-12) => (Number.isFinite(v) ? Math.max(floor, v) : floor);
