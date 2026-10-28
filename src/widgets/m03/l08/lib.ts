// Utilidades de m03-l08 (regla de la cadena, JVP y VJP).
import type { Mat2, Vec2 } from '@/widgets/kit';
import { fmt } from '@/widgets/kit';

/* ------------------------------------------------------------------ */
/* Las dos aplicaciones del interactivo de la cadena                   */
/* ------------------------------------------------------------------ */

/** f: deformación suave del plano, f(x) = (x₁ + 0.35 x₂², x₂ − 0.35 x₁²). */
export const fMap = (x: Vec2): Vec2 => [x[0] + 0.35 * x[1] * x[1], x[1] - 0.35 * x[0] * x[0]];
export const Jf = (x: Vec2): Mat2 => [
  [1, 0.7 * x[1]],
  [-0.7 * x[0], 1],
];

/** g: una «capa» con tanh, g(y) = tanh(A y), con A fija. */
export const A_G: Mat2 = [
  [0.9, -0.55],
  [0.45, 0.75],
];
export const gMap = (y: Vec2): Vec2 => [
  Math.tanh(A_G[0][0] * y[0] + A_G[0][1] * y[1]),
  Math.tanh(A_G[1][0] * y[0] + A_G[1][1] * y[1]),
];
export const Jg = (y: Vec2): Mat2 => {
  const a = A_G[0][0] * y[0] + A_G[0][1] * y[1];
  const b = A_G[1][0] * y[0] + A_G[1][1] * y[1];
  const da = 1 - Math.tanh(a) ** 2;
  const db = 1 - Math.tanh(b) ** 2;
  return [
    [da * A_G[0][0], da * A_G[0][1]],
    [db * A_G[1][0], db * A_G[1][1]],
  ];
};

/* ------------------------------------------------------------------ */
/* Formato                                                             */
/* ------------------------------------------------------------------ */

/** número para TeX con signo menos correcto */
export const tn = (x: number, d = 2) => fmt(x, d).replace('−', '-');

export const texMat2 = (m: Mat2, d = 2) => `\\begin{bmatrix} ${tn(m[0][0], d)} & ${tn(m[0][1], d)} \\\\ ${tn(m[1][0], d)} & ${tn(m[1][1], d)} \\end{bmatrix}`;

const SUP: Record<string, string> = { '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻', '.': '·' };
/** 10 elevado a e, en texto plano con superíndices: 10⁶ (e entero) */
export const pow10 = (e: number) => (e === 0 ? '1' : e === 1 ? '10' : `10${String(e).split('').map((c) => SUP[c] ?? c).join('')}`);

/** recuento grande en notación científica legible: 1.10 × 10¹² (texto plano) */
export function sci(n: number): string {
  if (!Number.isFinite(n)) return '∞';
  if (n < 1e4) return String(Math.round(n));
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  return `${m.toFixed(2)} × ${pow10(e)}`;
}

/** lo mismo en TeX */
export function sciTex(n: number): string {
  if (n < 1e4) return String(Math.round(n));
  const e = Math.floor(Math.log10(n));
  const m = n / 10 ** e;
  return `${m.toFixed(2)} \\times 10^{${e}}`;
}
